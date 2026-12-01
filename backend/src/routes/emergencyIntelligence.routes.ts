import { exerciseJurisdiction, incidentScope } from '../services/jurisdiction.service.js';
import { Router } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { alertsForLocation } from './disasterAlerts.routes.js';
import { distanceKm } from '../utils/distance.js';
import { NotFoundError, ValidationError } from '../utils/errors.js';

const radiusKm = 5;
const evidenceHours = 24;

export function createEmergencyIntelligenceRouter(prisma?: PrismaClient) {
  const router = Router();
  router.get('/emergency-intelligence/:id', optionalAuthenticate, requireAuth,
    authorize('ADMIN', 'OPERATOR', 'RESPONDER'), async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const id = z.string().uuid().safeParse(req.params.id);
      if (!id.success) throw new ValidationError('Provide a valid incident ID.');
      const user = req.user!;
      const db = prisma ?? getPrismaClient();
      const scope = await incidentScope(db, user);
      const incident = await db.incidentReport.findFirst({
        where: { id: id.data, ...scope },
        select: { latitude: true, longitude: true, locationSource: true, verificationStatus: true, triage: true }
      });
      if (!incident) throw new NotFoundError('Emergency intelligence is unavailable for this incident.');
      const now = new Date();
      const since = new Date(now.getTime() - evidenceHours * 3600_000);
      const { latitude, longitude } = incident;
      const verifiedArea = latitude !== null && longitude !== null && incident.verificationStatus === 'VERIFIED' &&
        (incident.locationSource === 'GPS' || incident.locationSource === 'USER_PIN');
      const isDemo = exerciseJurisdiction();
      const areaAlerts = verifiedArea ? (await alertsForLocation(db, { latitude, longitude }, isDemo, now))
        .filter(alert => alert.status === 'PUBLISHED')
        .map(({ id, title, area, severity, source, sourceKind, expiresAt }) =>
          ({ id, title, area, severity, source, sourceKind, expiresAt })) : null;
      let areaEvidence = null;
      if (isDemo && process.env.GROUND_REPORTS_ENABLED === 'true' && verifiedArea) {
        const observations = await db.groundReport.findMany({
          where: {
            latitude: { gte: latitude - 0.046, lte: latitude + 0.046 }, longitude: { not: null },
            observedAt: { gte: since, lte: now }, locationCapturedAt: { gte: since, lte: now },
            status: { in: ['RECEIVED', 'VERIFIED', 'NEEDS_MORE_INFORMATION'] }
          },
          orderBy: [{ observedAt: 'desc' }, { id: 'asc' }], take: 501,
          select: { latitude: true, longitude: true, type: true, status: true }
        });
        const counts = new Map<string, { category: string; verified: number; unverified: number }>();
        for (const observation of observations.slice(0, 500)) {
          if (distanceKm(latitude, longitude, observation.latitude!, observation.longitude!) > radiusKm) continue;
          const group = counts.get(observation.type) ?? { category: observation.type, verified: 0, unverified: 0 };
          if (observation.status === 'VERIFIED') group.verified++;
          else group.unverified++;
          counts.set(observation.type, group);
        }
        areaEvidence = { radiusKm, since, generatedAt: now, limited: observations.length > 500, counts: [...counts.values()] };
      }
      const triage = incident.triage;
      const queueAgeSeconds = triage && !triage.assessedAt
        ? Math.max(0, Math.floor((now.getTime() - triage.queuedAt.getTime()) / 1000)) : null;
      res.json({
        success: true,
        data: {
          triage: triage ? { ...triage, queueAgeSeconds, assessmentDelayed: queueAgeSeconds !== null && queueAgeSeconds >= 60 } : null,
          areaAlerts, areaEvidence, areaRiskState: 'UNAVAILABLE'
        },
        requestId: res.locals.requestId
      });
    });
  return router;
}

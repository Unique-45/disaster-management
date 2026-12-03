import { exerciseJurisdiction, incidentScope, lockStaffGrant } from '../services/jurisdiction.service.js';
import { Router } from 'express';
import { IncidentType, type Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { alertsForLocation } from './disasterAlerts.routes.js';
import { distanceKm } from '../utils/distance.js';
import { areaAssessmentReadback, createAreaAssessment, phase5AreaEnabled } from '../services/areaIntelligence.service.js';
import { model3ExerciseEnabled, readAssignedTeamAdvisory } from '../services/emergencyTriage.service.js';
import { evaluateRouteExercise } from '../integrations/facultyModel.js';
import { NotFoundError, ValidationError } from '../utils/errors.js';

const radiusKm = 5;
const evidenceHours = 24;

export function createEmergencyIntelligenceRouter(prisma?: PrismaClient) {
  const router = Router();
  const dbFor = () => prisma ?? getPrismaClient();
  const idSchema = z.string().uuid();
  const simulationRoute = z.object({
    start: z.string().min(1).max(32), goal: z.string().min(1).max(32),
    evidenceAt: z.string().datetime({ offset: true }),
    blocked: z.array(z.tuple([z.string().max(32), z.string().max(32)])).max(6)
  }).strict();
  router.post('/emergency-intelligence/:id/area-assessments', optionalAuthenticate, requireAuth, authorize('ADMIN'), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!phase5AreaEnabled()) throw new NotFoundError();
    const input = z.object({ requestKey: idSchema }).strict().safeParse(req.body);
    const id = idSchema.safeParse(req.params.id);
    if (!id.success || !input.success) throw new ValidationError('Use an incident ID and a unique request key.');
    const db = dbFor();
    const incident = await db.incidentReport.findFirst({ where: { id: id.data, ...await incidentScope(db, req.user!, 'LOCATION') }, select: { id: true } });
    if (!incident) throw new NotFoundError();
    const data = await createAreaAssessment(db, incident.id, input.data.requestKey, req.user!.id);
    res.json({ success: true, data });
  });
  router.post('/emergency-intelligence/:id/route-exercise', optionalAuthenticate, requireAuth, authorize('RESPONDER'), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!exerciseJurisdiction()) throw new NotFoundError();
    const id = idSchema.safeParse(req.params.id);
    const input = simulationRoute.safeParse(req.body);
    if (!id.success || !input.success) throw new ValidationError('Check the routing exercise fields.');
    const db = dbFor();
    const where = { id: id.data, ...await incidentScope(db, req.user!) };
    if (!await db.incidentReport.count({ where })) throw new NotFoundError();
    const data = await evaluateRouteExercise({ ...input.data, asOf: new Date().toISOString() });
    if (!await db.incidentReport.count({ where })) throw new NotFoundError();
    res.json({ success: true, data });
  });
  router.put('/rescue-teams/:id/readiness', optionalAuthenticate, requireAuth, authorize('ADMIN', 'OPERATOR'), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const input = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
      available: z.boolean(), capacity: z.number().int().min(0).max(100),
      capabilities: z.array(z.nativeEnum(IncidentType)).min(1).max(7) }).strict().safeParse(req.body);
    const id = idSchema.safeParse(req.params.id);
    if (!input.success || !id.success) throw new ValidationError('Check the team readiness fields.');
    const data = await dbFor().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM rescue_teams WHERE id = ${id.data} FOR UPDATE`;
      const team = await tx.rescueTeam.findUnique({ where: { id: id.data } });
      if (!team?.isActive || !team.jurisdictionKey) throw new NotFoundError();
      await lockStaffGrant(tx, req.user!, team.jurisdictionKey, 'ASSIGN');
      const next = { ...input.data, capabilities: [...new Set(input.data.capabilities)], reportedAt: new Date(), reportedBy: req.user!.id };
      return tx.rescueTeamReadiness.upsert({ where: { teamId: team.id }, create: { teamId: team.id, ...next }, update: next,
        select: { teamId: true, reportedAt: true } });
    });
    res.json({ success: true, data });
  });
  router.get('/emergency-intelligence/:id/triage-history', optionalAuthenticate, requireAuth, authorize('ADMIN', 'OPERATOR'), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) throw new ValidationError('Provide a valid incident ID.');
    const db = dbFor();
    const incident = await db.incidentReport.findFirst({
      where: { id: id.data, ...await incidentScope(db, req.user!, 'ASSIGN') }, select: { id: true }
    });
    if (!incident) throw new NotFoundError();
    const items = await db.emergencyTriageRun.findMany({
      where: { incidentId: incident.id }, orderBy: { attempt: 'desc' }, take: 25
    });
    res.json({ success: true, data: { items } });
  });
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
      const assignedRecommendation = model3ExerciseEnabled() && user.role === 'RESPONDER' && user.rescueTeamId && triage?.assessedAt
        ? await readAssignedTeamAdvisory(db, id.data, user.rescueTeamId, now) : null;
      const model2 = phase5AreaEnabled() && user.role === 'ADMIN' && verifiedArea
        ? await db.areaIntelligenceAssessment.findFirst({
          where: { incidentId: id.data }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: areaAssessmentReadback
        }) : null;
      const queueAgeSeconds = triage && !triage.assessedAt
        ? Math.max(0, Math.floor((now.getTime() - triage.queuedAt.getTime()) / 1000)) : null;
      res.json({
        success: true,
        data: {
          triage: triage ? { ...triage, queueAgeSeconds, assessmentDelayed: queueAgeSeconds !== null && queueAgeSeconds >= 60 } : null,
          areaAlerts, areaEvidence, model2, assignedRecommendation, areaAssessmentAvailable: phase5AreaEnabled() && user.role === 'ADMIN' && verifiedArea, routeExerciseAvailable: isDemo && user.role === 'RESPONDER', areaRiskState: 'UNAVAILABLE'
        },
        requestId: res.locals.requestId
      });
    });
  return router;
}

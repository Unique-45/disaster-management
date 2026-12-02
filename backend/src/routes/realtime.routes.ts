import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { exerciseJurisdiction, jurisdictionScope } from '../services/jurisdiction.service.js';
import { canDeliverRealtimeEvent, realtimeHub, type RealtimeEnvelope } from '../services/realtime.service.js';

export function createRealtimeRouter(prismaClient?: PrismaClient): Router {
  const router = Router();
  const db = () => prismaClient ?? getPrismaClient();

  router.get(
    '/realtime/stream',
    optionalAuthenticate,
    requireAuth,
    authorize('ADMIN', 'OPERATOR', 'RESPONDER'),
    (req, res) => {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const user = req.user!;
      res.write(`event: connected\ndata: ${JSON.stringify({ role: user.role, timestamp: new Date().toISOString() })}\n\n`);

      let closed = false;
      const onEvent = async (event: RealtimeEnvelope) => {
        if (closed || res.writableEnded) return;
        try {
          if (await canDeliverRealtimeEvent(db(), user, event)) {
            res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
          }
        } catch {
          // Do not terminate stream on transient read errors.
        }
      };

      const heartbeat = setInterval(() => {
        if (!closed && !res.writableEnded) {
          res.write(`: ping ${Date.now()}\n\n`);
        }
      }, 15_000);
      heartbeat.unref();

      realtimeHub.on('event', onEvent);

      req.on('close', () => {
        closed = true;
        clearInterval(heartbeat);
        realtimeHub.off('event', onEvent);
      });
    }
  );

  router.get(
    '/operations/live-locations',
    optionalAuthenticate,
    requireAuth,
    authorize('ADMIN', 'OPERATOR'),
    async (req, res, next) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const user = req.user!;
        const client = db();
        const scope = exerciseJurisdiction()
          ? null
          : await jurisdictionScope(client, user, 'LOCATION');
        const allowedKeys = scope?.jurisdictionKey?.in ?? [];

        if (!exerciseJurisdiction() && allowedKeys.length === 0) {
          res.json({
            success: true,
            data: { rescueTeams: [], citizens: [] },
            requestId: res.locals.requestId
          });
          return;
        }

        const now = new Date();
        const teamRows = await client.rescueTeam.findMany({
          where: {
            isActive: true,
            ...(exerciseJurisdiction() ? {} : { jurisdictionKey: { in: allowedKeys } })
          },
          select: {
            id: true,
            name: true,
            teamType: true,
            jurisdictionKey: true,
            availability: true,
            lastLatitude: true,
            lastLongitude: true,
            locationAccuracyMeters: true,
            locationUpdatedAt: true
          },
          orderBy: { name: 'asc' }
        });

        const rescueTeams = teamRows.map(team => ({
          teamId: team.id,
          teamName: team.name,
          teamType: team.teamType,
          availability: team.availability ?? 'AVAILABLE',
          latitude: team.lastLatitude ?? null,
          longitude: team.lastLongitude ?? null,
          accuracyMeters: team.locationAccuracyMeters ?? null,
          locationUpdatedAt: team.locationUpdatedAt?.toISOString() ?? null
        }));

        const citizenRows = await client.nearbyPosition.findMany({
          where: { expiresAt: { gt: now } },
          select: {
            userId: true,
            latitude: true,
            longitude: true,
            accuracyMeters: true,
            capturedAt: true,
            expiresAt: true,
            user: { select: { displayName: true } }
          },
          orderBy: { capturedAt: 'desc' },
          take: 100
        });

        res.json({
          success: true,
          data: {
            rescueTeams,
            citizens: citizenRows.map(row => ({
              userId: row.userId,
              displayName: row.user.displayName ?? 'Citizen Responder',
              latitude: row.latitude,
              longitude: row.longitude,
              accuracyMeters: row.accuracyMeters,
              capturedAt: row.capturedAt.toISOString(),
              expiresAt: row.expiresAt.toISOString()
            }))
          },
          requestId: res.locals.requestId
        });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}

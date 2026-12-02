import { incidentScope } from '../services/jurisdiction.service.js';
import { realtimeHub } from '../services/realtime.service.js';
import { Router } from 'express';
import type { IncidentStatus, NearbyResponse, Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { closedIncidentStates, nearbyEnabled, positionLeaseMs } from '../services/nearbyEmergency.service.js';
import { ConflictError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const fix = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(100),
  capturedAt: z.string().datetime({ offset: true }).transform(value => new Date(value))
}).strict();
const responseInput = z.object({
  response: z.enum(['OFFERED', 'DECLINED', 'WITHDRAWN'])
}).strict();
const transitions: Record<NearbyResponse, readonly NearbyResponse[]> = {
  NONE: ['OFFERED', 'DECLINED'],
  OFFERED: ['WITHDRAWN'],
  DECLINED: ['OFFERED'],
  WITHDRAWN: ['OFFERED', 'DECLINED']
};
const uuid = z.string().uuid();
const closed = (status: IncidentStatus) => closedIncidentStates.some(state => state === status);

function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new ValidationError('Check the nearby emergency request fields.');
  return parsed.data;
}

export function createNearbyEmergencyRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();
  const auth = [optionalAuthenticate, requireAuth];
  const citizen = [...auth, authorize('CITIZEN')];

  router.use(['/nearby', '/incident-volunteers'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!nearbyEnabled()) return next(new ServiceUnavailableError('Nearby emergency inbox is unavailable.'));
    next();
  });

  router.post('/nearby/position', ...citizen, async (req, res) => {
    const input = parse(fix, req.body);
    const now = Date.now();
    if (input.capturedAt.getTime() > now + 15_000 || input.capturedAt.getTime() <= now - positionLeaseMs) {
      throw new ValidationError('Share a recent location fix.');
    }
    const userId = req.user!.id;
    const expiresAt = new Date(Math.min(input.capturedAt.getTime(), now) + positionLeaseMs);
    await db().$executeRaw`
      INSERT INTO "nearby_positions" ("userId", "latitude", "longitude", "accuracyMeters", "capturedAt", "expiresAt")
      VALUES (${userId}, ${input.latitude}, ${input.longitude}, ${input.accuracyMeters}, ${input.capturedAt}, ${expiresAt})
      ON CONFLICT ("userId") DO UPDATE SET
        "latitude" = CASE WHEN EXCLUDED."capturedAt" >= "nearby_positions"."capturedAt" THEN EXCLUDED."latitude" ELSE "nearby_positions"."latitude" END,
        "longitude" = CASE WHEN EXCLUDED."capturedAt" >= "nearby_positions"."capturedAt" THEN EXCLUDED."longitude" ELSE "nearby_positions"."longitude" END,
        "accuracyMeters" = CASE WHEN EXCLUDED."capturedAt" >= "nearby_positions"."capturedAt" THEN EXCLUDED."accuracyMeters" ELSE "nearby_positions"."accuracyMeters" END,
        "expiresAt" = CASE WHEN EXCLUDED."capturedAt" >= "nearby_positions"."capturedAt" THEN EXCLUDED."expiresAt" ELSE "nearby_positions"."expiresAt" END,
        "capturedAt" = GREATEST(EXCLUDED."capturedAt", "nearby_positions"."capturedAt")
    `;
    realtimeHub.publish({
      type: 'location.citizen',
      payload: {
        userId,
        latitude: input.latitude,
        longitude: input.longitude,
        accuracyMeters: input.accuracyMeters,
        capturedAt: input.capturedAt.toISOString()
      }
    });
    res.status(204).end();
  });

  router.post('/nearby/position/clear', ...citizen, async (req, res) => {
    await db().nearbyPosition.deleteMany({ where: { userId: req.user!.id } });
    res.status(204).end();
  });

  router.get('/nearby/inbox', ...citizen, async (req, res) => {
    const now = new Date();
    const rows = await db().nearbyNotification.findMany({
      where: { recipientId: req.user!.id, incidentId: { not:null } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 100,
      select: {
        id: true, distanceBand: true, createdAt: true, openedAt: true, response: true, attempts:{select:{state:true}},
        event: { select: {
          expiresAt: true, incident: {
            select: { incidentType: true, reportKind: true, severity: true, status: true, verificationStatus: true }
          }
        } }
      }
    });
    const items = rows.flatMap(({ event, attempts, ...row }) => !event ? [] : [{
      ...row,
      incidentType: event.incident.incidentType,
      reportKind: event.incident.reportKind,
      severity: event.incident.severity,
      authorityVerified: event.incident.verificationStatus === 'VERIFIED',
      active: event.expiresAt > now && !closed(event.incident.status),
      expiresAt: event.expiresAt,
      channel: 'IN_APP',
      pushState: attempts.length ? 'EXERCISE_ATTEMPTS_RECORDED' : 'UNAVAILABLE',
      exerciseAttemptStates: attempts.map(attempt => attempt.state)
    }]);
    res.json({ success: true, data: { items }, requestId: res.locals.requestId });
  });

  router.patch('/nearby/inbox/:id/open', ...citizen, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const recipientId = req.user!.id;
    await db().nearbyNotification.updateMany({ where: { id, recipientId, incidentId:{not:null}, openedAt: null }, data: { openedAt: new Date() } });
    const row = await db().nearbyNotification.findFirst({ where: { id, recipientId, incidentId:{not:null} }, select: { openedAt: true } });
    if (!row?.openedAt) throw new NotFoundError('Notification was not found.');
    res.json({ success: true, data: row, requestId: res.locals.requestId });
  });

  router.patch('/nearby/inbox/:id/response', ...citizen, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const { response } = parse(responseInput, req.body);
    const recipientId = req.user!.id;
    const result = await db().$transaction(async tx => {
      const own = await tx.nearbyNotification.findFirst({
        where: { id, recipientId }, include: { event: { select: { expiresAt: true } } }
      });
      if (!own?.event || !own.incidentId) throw new NotFoundError('Notification was not found.');
      const [incident] = await tx.$queryRaw<{ status: IncidentStatus }[]>`
        SELECT "status" FROM "incident_reports" WHERE "id" = ${own.incidentId} FOR UPDATE
      `;
      const now = new Date();
      if (own.response === response) return { response, respondedAt: own.respondedAt };
      if (!incident || closed(incident.status) || own.event.expiresAt <= now) {
        throw new ConflictError('This emergency is no longer accepting responses.');
      }
      if (!own.openedAt || !transitions[own.response].includes(response)) {
        throw new ConflictError('This response is unavailable. Refresh the notification.');
      }
      const saved = await tx.nearbyNotification.updateMany({
        where: { id, recipientId, response: own.response }, data: { response, respondedAt: now }
      });
      if (saved.count !== 1) throw new ConflictError('The response changed. Refresh and try again.');
      await tx.nearbyResponseChange.create({ data: { notificationId: id, response } });
      return { response, respondedAt: now };
    });
    res.json({ success: true, data: result, requestId: res.locals.requestId });
  });

  router.get('/incident-volunteers/:incidentId', ...auth, async (req, res) => {
    const user = req.user!;
    const incidentId = parse(uuid, req.params.incidentId);
    const scope = await incidentScope(db(), user);
    const data = await db().incidentReport.findFirst({
      where: { AND: [{ id: incidentId }, scope] },
      select: {
        status: true,
        nearbyEvent: { select: {
          createdAt: true, processedAt: true, expiresAt: true,
          recipients: { select: { id: true, response: true, respondedAt: true, openedAt: true, _count:{select:{attempts:true}} } }
        } }
      }
    });
    if (!data) throw new NotFoundError('Incident volunteer information was not found.');
    const event = data.nearbyEvent;
    const active = !closed(data.status) && event?.expiresAt != null && event.expiresAt > new Date();
    const items = event?.recipients.filter(row => row.response === 'OFFERED' || row.response === 'WITHDRAWN').map(row => ({
      id: row.id, response: active || row.response === 'WITHDRAWN' ? row.response : 'CLOSED',
      respondedAt: row.respondedAt
    })) ?? [];
    res.json({ success: true, data: {
      active, items, queuedAt: event?.createdAt ?? null,
      processedAt: event?.processedAt ?? null,
      inboxEntries: event?.recipients.length ?? 0,
      recipientOpens: event?.recipients.filter(row => row.openedAt != null).length ?? 0,
      pushState: event?.recipients.some(row => row._count.attempts > 0) ? 'EXERCISE_ATTEMPTS_RECORDED' : 'UNAVAILABLE'
    }, requestId: res.locals.requestId });
  });

  return router;
}

import { requireCurrentAreaCandidate, areaRadiusKm, phase5AreaEnabled } from '../services/areaIntelligence.service.js';
import { queueNotice, communicationEnabled } from '../services/communication.service.js';
import { Router, type RequestHandler } from 'express';
import { IncidentType, type DisasterAlert, type Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { distanceKm } from '../utils/distance.js';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors.js';

const geography = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180)
}).strict();
const content = geography.extend({
  type: z.nativeEnum(IncidentType),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(10).max(3000),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  area: z.string().trim().min(2).max(140),
  radiusKm: z.number().min(0.1).max(50),
  expiresAt: z.string().datetime({ offset: true }).transform(value => new Date(value))
});
const revision = z.number().int().positive();
const changes = z.discriminatedUnion('action', [
  z.object({ action: z.literal('EDIT'), revision, content }).strict(),
  z.object({
    action: z.enum(['PUBLISH', 'RESOLVE', 'CANCEL', 'EXPIRE']),
    revision
  }).strict()
]);

function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError('Check the disaster alert fields.', result.error.issues.map(issue => ({
      field: issue.path.join('.'), message: issue.message
    })));
  }
  return result.data;
}

function statusAt(alert: DisasterAlert, now: Date) {
  return alert.status === 'PUBLISHED' && alert.expiresAt <= now ? 'EXPIRED' : alert.status;
}

function publicAlert(alert: DisasterAlert, now: Date) {
  return {
    id: alert.id,
    type: alert.type,
    title: alert.title,
    description: alert.description,
    severity: alert.severity,
    area: alert.area,
    publishedAt: alert.publishedAt,
    expiresAt: alert.expiresAt,
    updatedAt: alert.updatedAt,
    status: statusAt(alert, now),
    revision: alert.revision,
    source: alert.isDemo ? 'Local exercise' : 'ResQ-Safe 360 Admin',
    sourceKind: alert.isDemo ? 'DEMO' : 'PLATFORM_AUTHORITY'
  };
}

export async function alertsForLocation(
  db: PrismaClient, point: { latitude: number; longitude: number }, isDemo: boolean, now: Date
) {
  const recent = new Date(now.getTime() - 24 * 3600_000);
  const alerts = await db.disasterAlert.findMany({
    where: {
      isDemo,
      status: { in: ['PUBLISHED', 'RESOLVED', 'CANCELLED', 'EXPIRED'] },
      publishedAt: { not: null },
      latitude: { gte: point.latitude - 0.46, lte: point.latitude + 0.46 },
      OR: [
        { status: 'PUBLISHED', expiresAt: { gte: recent } },
        { updatedAt: { gte: recent }, status: { not: 'PUBLISHED' } }
      ]
    },
    orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }]
  });
  return alerts.filter(alert =>
    distanceKm(point.latitude, point.longitude, alert.latitude, alert.longitude) <= alert.radiusKm
  ).slice(0, 100).map(alert => publicAlert(alert, now));
}

async function recordChange(db: Prisma.TransactionClient, alert: DisasterAlert, actorId: string) {
  await db.disasterAlertChange.create({
    data: {
      alertId: alert.id,
      revision: alert.revision,
      actorId,
      status: alert.status,
      snapshot: {
        ...publicAlert(alert, alert.updatedAt),
        publishedAt: alert.publishedAt?.toISOString() ?? null,
        expiresAt: alert.expiresAt.toISOString(),
        updatedAt: alert.updatedAt.toISOString(),
        latitude: alert.latitude,
        longitude: alert.longitude,
        radiusKm: alert.radiusKm
      }
    }
  });
}

export function createDisasterAlertsRouter(prisma?: PrismaClient, isDemo = false) {
  const router = Router();
  const database = () => prisma ?? getPrismaClient();
  const admin = [optionalAuthenticate, requireAuth, authorize('ADMIN')];
  const restricted: RequestHandler = (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  };

  router.get('/operations/disaster-alerts', restricted, ...admin, async (_req, res) => {
    const now = new Date();
    const alerts = await database().disasterAlert.findMany({
      where: { isDemo },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      take: 100
    });
    res.json({
      success: true,
      data: { items: alerts.map(alert => ({ ...alert, displayStatus: statusAt(alert, now) })) },
      requestId: res.locals.requestId
    });
  });

  router.post('/operations/disaster-alerts', restricted, ...admin, async (req, res) => {
    const fields = parse(content, req.body);
    if (fields.expiresAt <= new Date()) throw new ValidationError('Choose a future expiration time.');
    const alert = await database().$transaction(async db => {
      const draft = await db.disasterAlert.create({ data: { ...fields, isDemo } });
      await recordChange(db, draft, req.user!.id);
      return draft;
    });
    res.status(201).json({
      success: true, data: { ...alert, displayStatus: alert.status }, requestId: res.locals.requestId
    });
  });

  router.post('/operations/disaster-alerts/area-candidates/:id', restricted, ...admin, async (req, res) => {
    if (!isDemo || !phase5AreaEnabled() || !communicationEnabled()) throw new NotFoundError();
    const id = parse(z.string().uuid(), req.params.id);
    const alert = await database().$transaction(async db => {
      await db.$queryRaw`SELECT id FROM area_intelligence_assessments WHERE id = ${id} FOR UPDATE`;
      const assessment = await db.areaIntelligenceAssessment.findUnique({ where: { id } });
      if (!assessment) throw new NotFoundError();
      if (assessment.alertId) return db.disasterAlert.findUniqueOrThrow({ where: { id: assessment.alertId } });
      await requireCurrentAreaCandidate(db, assessment, new Date());
      const draft = await db.disasterAlert.create({ data: {
        type: 'FLOOD', severity: 'HIGH', isDemo: true, title: 'Simulated area weather exercise',
        description: 'Simulation only. The exercise tests the area notification workflow.',
        area: 'Model 2 exercise area', latitude: assessment.latitude, longitude: assessment.longitude,
        radiusKm: areaRadiusKm, expiresAt: assessment.validUntil
      } });
      await recordChange(db, draft, req.user!.id);
      await db.areaIntelligenceAssessment.update({ where: { id }, data: { alertId: draft.id } });
      return draft;
    }, { isolationLevel: 'Serializable' });
    res.json({ success: true, data: { id: alert.id, revision: alert.revision, status: alert.status } });
  });

  router.patch('/operations/disaster-alerts/:id', restricted, ...admin, async (req, res) => {
    const input = parse(changes, req.body);
    const alert = await database().$transaction(async db => {
      const prior = await db.disasterAlert.findFirst({ where: { id: parse(z.string().uuid(), req.params.id), isDemo }, include: { areaAssessment: true } });
      if (!prior) throw new NotFoundError('Disaster alert was not found.');
      const now = new Date();
      const current = statusAt(prior, now);
      const updates: Prisma.DisasterAlertUpdateManyMutationInput = { revision: { increment: 1 } };
      switch (input.action) {
        case 'EDIT':
          if (prior.areaAssessment) throw new ConflictError('Regenerate area evidence to change this exercise draft.');
          if (current !== 'DRAFT' && current !== 'PUBLISHED') {
            throw new ConflictError('Only drafts and current published alerts can be edited.');
          }
          if (input.content.expiresAt <= now) throw new ValidationError('Choose a future expiration time.');
          Object.assign(updates, input.content);
          break;
        case 'PUBLISH':
          if (prior.areaAssessment) {
            if (!phase5AreaEnabled() || !communicationEnabled()) throw new NotFoundError();
            const draft = await db.disasterAlertChange.findUniqueOrThrow({
              where: { alertId_revision: { alertId: prior.id, revision: 1 } }, select: { actorId: true }
            });
            if (prior.areaAssessment.actorId === req.user!.id || draft.actorId === req.user!.id) {
              throw new ConflictError('A different administrator must authorize this simulation exercise.');
            }
            await requireCurrentAreaCandidate(db, prior.areaAssessment, now);
          }
          if (current !== 'DRAFT') throw new ConflictError('Only draft alerts can be published.');
          if (prior.expiresAt <= now) throw new ValidationError('Choose a future expiration time.');
          updates.status = 'PUBLISHED';
          updates.publishedAt = now;
          break;
        case 'RESOLVE':
          if (current !== 'PUBLISHED') throw new ConflictError('Only current published alerts can be resolved.');
          updates.status = 'RESOLVED';
          break;
        case 'CANCEL':
          if (current !== 'DRAFT' && current !== 'PUBLISHED') {
            throw new ConflictError('Only drafts and current published alerts can be cancelled.');
          }
          updates.status = 'CANCELLED';
          break;
        case 'EXPIRE':
          if (prior.status !== 'PUBLISHED') throw new ConflictError('Only published alerts can be expired.');
          updates.status = 'EXPIRED';
          updates.expiresAt = prior.expiresAt < now ? prior.expiresAt : now;
          break;
      }
      const update = await db.disasterAlert.updateMany({
        where: { id: prior.id, revision: input.revision }, data: updates
      });
      if (update.count !== 1) throw new ConflictError('The alert was updated. Refresh before editing.');
      const saved = await db.disasterAlert.findUniqueOrThrow({ where: { id: prior.id } });
      await recordChange(db, saved, req.user!.id);
      if (saved.status !== 'DRAFT') await queueNotice(db, saved.id + ':' + saved.revision, 'WARNING_' + saved.status, {admin:true}, 2);
      if (saved.publishedAt && saved.isDemo === (process.env.RESQ_LOCAL_DEMO === 'true')) {
        await queueNotice(db, saved.id + ':' + saved.revision, 'AREA_WARNING_' + saved.status,
          {warning:saved.id,revision:saved.revision},2,saved.status === 'PUBLISHED' ? saved.expiresAt : undefined);
      }
      return saved;
    }, { isolationLevel: 'Serializable' });
    res.json({ success: true, data: { ...alert, displayStatus: alert.status }, requestId: res.locals.requestId });
  });

  router.get('/operations/disaster-alerts/:id/history', restricted, ...admin, async (req, res) => {
    const alert = await database().disasterAlert.findFirst({ where: { id: parse(z.string().uuid(), req.params.id), isDemo }, select: { id: true } });
    if (!alert) throw new NotFoundError('Disaster alert was not found.');
    const items = await database().disasterAlertChange.findMany({
      where: { alertId: alert.id }, orderBy: { revision: 'desc' }, take: 100
    });
    res.json({ success: true, data: { items }, requestId: res.locals.requestId });
  });

  router.post('/disaster-alerts/feed', restricted, optionalAuthenticate, requireAuth, authorize('CITIZEN'), async (req, res) => {
    const point = parse(geography, req.body);
    const now = new Date();
    const items = await alertsForLocation(database(), point, isDemo, now);
    res.json({ success: true, data: { items }, requestId: res.locals.requestId });
  });

  return router;
}

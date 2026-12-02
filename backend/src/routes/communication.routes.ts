import { createHash } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import { optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { communicationEnabled, localExercise, noticeScope, queueNotice } from '../services/communication.service.js';
import { ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const uuid = z.string().uuid();
const device = z.object({ deviceId: uuid, token: z.string().regex(/^exercise-[A-Za-z0-9_-]{24,150}$/), permission: z.literal(true) }).strict();
export function communicationRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();
  router.use(optionalAuthenticate, requireAuth, (_req,res,next) => {
    res.set('Cache-Control','no-store');
    next(communicationEnabled() ? undefined : new ServiceUnavailableError('Communication inbox unavailable.'));
  });
  router.get('/summary', async (req,res) => {
    if (req.user!.role !== 'ADMIN' || !localExercise()) throw new ForbiddenError();
    const [queued,processed] = await db().$transaction([
      db().communicationEvent.count({where:{synthetic:true,processedAt:null}}),
      db().communicationEvent.count({where:{synthetic:true,processedAt:{not:null}}})
    ]);
    const attempts=await db().pushAttempt.groupBy({by:['state'],_count:{_all:true}});
    res.json({success:true,data:{queued,processed,attempts:attempts.map(a=>({state:a.state,count:a._count._all})),synthetic:true},requestId:res.locals.requestId});
  });
  router.get('/', async (req,res) => {
    const where = await noticeScope(db(), req.user!);
    const cursor = req.query.before;
    if (cursor && (!uuid.safeParse(cursor).success || !await db().nearbyNotification.count({ where: { ...where, id: String(cursor) } }))) throw new NotFoundError();
    const rows = await db().nearbyNotification.findMany({ where, take: 51, orderBy: [{ createdAt:'desc' },{ id:'desc' }],
      ...(cursor && { cursor: { id: String(cursor) }, skip: 1 }), select: { id:true, createdAt:true, openedAt:true, acknowledgedAt:true,
        communication: { select: { kind:true, sourceIncidentId:true, priority:true, synthetic:true, expiresAt:true, createdAt:true } },
        attempts: { select: { state:true, tries:true, acceptedAt:true, deliveredAt:true } } } });
    const items = rows.slice(0,50).map(({ communication, ...entry }) => ({ ...entry, ...communication, eventAt: communication!.createdAt,
      state: entry.acknowledgedAt ? 'ACKNOWLEDGED' : communication!.expiresAt <= new Date() ? 'EXPIRED' : entry.openedAt ? 'READ' : 'INBOX_AVAILABLE' }));
    res.json({ success:true,data:{ items, nextCursor: rows.length > 50 ? items.at(-1)?.id : null },requestId:res.locals.requestId });
  });
  router.post('/devices', async (req,res) => {
    const input = device.safeParse(req.body);
    const user = req.user!;
    const sessionId = user.sessionId;
    if (!localExercise() || !sessionId) throw new ForbiddenError('Exercise device binding unavailable.');
    if (!input.success) throw new ValidationError('Expected permission and an exercise device token.');
    const { deviceId, token } = input.data;
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const data = await db().$transaction(async tx => {
      // Keep registration and session revocation in a consistent lock order.
      await tx.$queryRaw`SELECT "id" FROM "auth_sessions" WHERE "id" = ${sessionId} FOR UPDATE`;
      const session = await tx.authSession.findFirst({
        where: { id: sessionId, userId: user.id, role: user.role, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true }
      });
      if (!session) throw new ForbiddenError('Exercise device binding requires a current session.');

      const bindings = await tx.pushBinding.findMany({
        where: { OR: [{ deviceId }, { tokenHash }] },
        include: { session: { select: { userId: true } } }
      });
      if (bindings.some(binding => binding.tokenHash === tokenHash && binding.deviceId !== deviceId)) {
        throw new ForbiddenError('Exercise token is already bound to another device.');
      }
      const previous = bindings.find(binding => binding.deviceId === deviceId);
      if (previous && previous.session.userId !== user.id && previous.tokenHash !== tokenHash) {
        throw new ForbiddenError('Device reassignment requires the existing exercise token.');
      }
      if (previous?.sessionId === sessionId && previous.tokenHash === tokenHash && !previous.revokedAt) {
        return { id: previous.id };
      }
      // Only the synthetic adapter supports reassignment. Never accept a live provider token here.
      if (previous) {
        await tx.pushBinding.update({ where: { id: previous.id }, data: {
          revokedAt: previous.revokedAt ?? new Date(),
          deviceId: previous.id,
          tokenHash: createHash('sha256').update(previous.id).digest('hex')
        } });
        await tx.pushAttempt.updateMany({
          where: { bindingId: previous.id, state: 'QUEUED' }, data: { state: 'CANCELLED' }
        });
      }
      return tx.pushBinding.create({ data: { deviceId, tokenHash, sessionId }, select: { id: true } });
    }, {isolationLevel:'Serializable'});
    res.json({success:true,data,requestId:res.locals.requestId});
  });
  router.post('/devices/:id/receipts/:notice', async (req,res) => {
    if (!localExercise() || !req.user!.sessionId) throw new ForbiddenError();
    const updated = await db().pushAttempt.updateMany({where:{
      bindingId:req.params.id, notificationId:req.params.notice, state:'PROVIDER_ACCEPTED',
      binding:{sessionId:req.user!.sessionId,revokedAt:null}, notification:{recipientId:req.user!.id,
        OR:[{incidentId:{not:null}},await noticeScope(db(), req.user!)]}
    },data:{state:'DEVICE_REPORTED',deliveredAt:new Date()}});
    if (!updated.count && !await db().pushAttempt.count({where:{bindingId:req.params.id,notificationId:req.params.notice,
      state:'DEVICE_REPORTED',binding:{sessionId:req.user!.sessionId,revokedAt:null},notification:{recipientId:req.user!.id,OR:[{incidentId:{not:null}},await noticeScope(db(), req.user!)]}}})) throw new NotFoundError();
    res.json({success:true,data:{state:'DEVICE_REPORTED',synthetic:true},requestId:res.locals.requestId});
  });
  router.delete('/devices/:id', async (req,res) => {
    if (!req.user!.sessionId) throw new ForbiddenError();
    await db().$transaction(async tx => {
      const changed = await tx.pushBinding.updateMany({where:{id:req.params.id,sessionId:req.user!.sessionId},data:{revokedAt:new Date()}});
      if (!changed.count) throw new NotFoundError();
      await tx.pushAttempt.updateMany({where:{bindingId:req.params.id,state:'QUEUED'},data:{state:'CANCELLED'}});
    });
    res.status(204).end();
  });
  router.post('/:id/:action', async (req,res) => {
    const {id,action} = req.params;
    if (!uuid.safeParse(id).success || !['open','acknowledge'].includes(action)) throw new NotFoundError();
    const where = { ...await noticeScope(db(), req.user!), id };
    const now = new Date();
    const record = await db().$transaction(async tx => {
      const row = await tx.nearbyNotification.findFirst({ where, include:{communication:true} });
      if (!row) throw new NotFoundError();
      if (action === 'acknowledge' && !row.acknowledgedAt && row.communication!.expiresAt <= now) throw new ConflictError('This notification expired.');
      await tx.nearbyNotification.updateMany({where:{...where,openedAt:null},data:{openedAt:now}});
      if (action === 'acknowledge') {
        const changed = await tx.nearbyNotification.updateMany({where:{...where,acknowledgedAt:null},data:{acknowledgedAt:now}});
        const incidentId = row.communication!.sourceIncidentId;
        if (changed.count && incidentId && req.user!.role === 'ADMIN' && row.communication!.kind === 'SOS_RECEIVED') {
          const incident = await tx.incidentReport.findUnique({where:{id:incidentId}, select:{reporterId:true}});
          if (incident?.reporterId) await queueNotice(tx, incidentId, 'AUTHORITY_ACKNOWLEDGED_SOS_NOTICE',
            {owner:incident.reporterId},2,undefined,incidentId);
        }
      }
      return tx.nearbyNotification.findFirstOrThrow({where,select:{id:true,openedAt:true,acknowledgedAt:true}});
    });
    res.json({success:true,data:record,requestId:res.locals.requestId});
  });
  return router;
}

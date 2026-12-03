import { createHash } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { Prisma, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import { optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { communicationEnabled, localExercise, noticeScope, queueNotice } from '../services/communication.service.js';
import { ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';
import { androidPushEnabled, protectAndroidToken } from '../integrations/push/android.js';
import { privateCaseNoticeDestination } from './operationalCases.routes.js';
import { incidentScope } from '../services/jurisdiction.service.js';
import { communityRecordScope, requireCommunityAdmin } from '../services/communityDeployment.js';
import { canOpenPollNotice } from './polls.routes.js';
import { canOpenReliefNotice } from './operationalRelief.routes.js';

const uuid = z.string().uuid();
const device = z.object({ deviceId: uuid, token: z.string().regex(/^exercise-[A-Za-z0-9_-]{24,150}$/), permission: z.literal(true) }).strict();
const androidDevice = device.extend({ platform: z.literal('ANDROID'),
  token: z.string().regex(/^(?!exercise-)[A-Za-z0-9_:-]{20,4096}$/) });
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
        communication: { select: { kind:true, sourceIncidentId:true, assignmentId:true, destinationKind:true,
          priority:true, synthetic:true, expiresAt:true, createdAt:true } },
        attempts: { select: { state:true, tries:true, acceptedAt:true, deliveredAt:true } } } });
    const items = rows.slice(0,50).map(({ communication, ...entry }) => {
      const { destinationKind, assignmentId, ...preview } = communication!;
      return { ...entry, ...preview, eventAt: preview.createdAt,
        hasDestination: Boolean(destinationKind || preview.sourceIncidentId || assignmentId),
        state: entry.acknowledgedAt ? 'ACKNOWLEDGED' : preview.expiresAt <= new Date() ? 'EXPIRED' : entry.openedAt ? 'READ' : 'INBOX_AVAILABLE' };
    });
    res.json({ success:true,data:{ items, nextCursor: rows.length > 50 ? items.at(-1)?.id : null },requestId:res.locals.requestId });
  });
  router.get('/:id/destination', async (req, res) => {
    const id = uuid.safeParse(req.params.id);
    if (!id.success) throw new NotFoundError();
    const user = req.user!;
    const prisma = db();
    const entry = await prisma.nearbyNotification.findFirst({
      where: { ...await noticeScope(prisma, user), id: id.data }, include: { communication: true }
    });
    const event = entry?.communication;
    if (!event || event.expiresAt <= new Date()) throw new NotFoundError();
    const kind = event.destinationKind ?? (user.role === 'RESPONDER' && event.assignmentId ? 'ASSIGNMENT' : 'INCIDENT');
    const target = event.destinationId ?? (kind === 'ASSIGNMENT' ? event.assignmentId : event.sourceIncidentId);
    if (!target) throw new NotFoundError();
    if (kind === 'CASE') {
      const data = await privateCaseNoticeDestination(prisma, target, user);
      res.json({ success: true, data });
      return;
    }
    let visible = false;
    if (kind === 'POLL' && user.role === 'CITIZEN') {
      visible = await canOpenPollNotice(prisma, user.id, target);
    } else if (kind === 'RELIEF' && user.role === 'CITIZEN') {
      visible = await canOpenReliefNotice(prisma, user.id, target);
    } else if (kind === 'ASSIGNMENT' && user.role === 'RESPONDER' && user.rescueTeamId) {
      visible = Boolean(await prisma.rescueAssignment.count({ where: { id: target, rescueTeamId: user.rescueTeamId } }));
    } else if (kind === 'INCIDENT') {
      visible = Boolean(await prisma.incidentReport.count({ where: { ...await incidentScope(prisma, user), id: target } }));
    } else if (['GROUND_REPORT', 'PENALTY'].includes(kind) && ['ADMIN', 'CITIZEN'].includes(user.role)) {
      if (user.role === 'ADMIN') {
        if (localExercise()) {
          visible = Boolean(await prisma.user.count({ where: { id: user.id, demoGroundReviewer: true, isActive: true } }));
        } else { await requireCommunityAdmin(prisma, user.id, 'REVIEW'); visible = true; }
      }
      if (user.role === 'CITIZEN' || visible) visible = Boolean(await prisma.groundReport.count({ where: {
        id: target, ...communityRecordScope(), ...(user.role === 'CITIZEN' && { reporterId: user.id })
      } }));
    } else if (kind === 'COMMUNITY_MATCH' && ['ADMIN', 'CITIZEN'].includes(user.role)) {
      if (user.role === 'ADMIN' && !localExercise()) await requireCommunityAdmin(prisma, user.id, 'READ');
      visible = Boolean(await prisma.communityMatch.count({ where: { id: target, request: communityRecordScope(),
        ...(user.role === 'CITIZEN' && { OR: [{ request: { ownerId: user.id } }, { offer: { ownerId: user.id } }] }) } }));
    } else if (kind === 'COMMUNITY_REQUEST' && user.role === 'CITIZEN') {
      visible = Boolean(await prisma.communityListing.count({ where: { id: target, ownerId: user.id, ...communityRecordScope() } }));
    }
    if (!visible) throw new NotFoundError();
    res.json({ success: true, data: { kind, id: target } });
  });
  router.post('/devices', async (req,res) => {
    const android = req.body?.platform === 'ANDROID';
    const input = (android ? androidDevice : device).safeParse(req.body);
    const user = req.user!;
    const sessionId = user.sessionId;
    if (!sessionId || (android ? !androidPushEnabled() || user.role !== 'CITIZEN' : !localExercise())) {
      throw new ForbiddenError('Device binding unavailable.');
    }
    if (!input.success) throw new ValidationError('Expected notification permission and a valid device token.');
    const { deviceId, token } = input.data;
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const data = await db().$transaction(async tx => {
      // Keep registration and session revocation in a consistent lock order.
      await tx.$queryRaw`SELECT id FROM auth_sessions WHERE id = ${sessionId} FOR UPDATE`;
      const session = await tx.authSession.findFirst({
        where: { id: sessionId, userId: user.id, role: user.role, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true }
      });
      if (!session) throw new ForbiddenError('Device binding requires a current session.');

      const bindings = await tx.pushBinding.findMany({
        where: { OR: [{ deviceId }, { tokenHash }] },
        include: { session: { select: { userId: true, revokedAt: true, expiresAt: true } } }
      });
      if (bindings.some(binding => binding.tokenHash === tokenHash && binding.deviceId !== deviceId)) {
        throw new ForbiddenError('Token is already bound to another device.');
      }
      const previous = bindings.find(binding => binding.deviceId === deviceId);
      if (previous && (previous.android !== android || (previous.session.userId !== user.id &&
        (android ? !previous.revokedAt && !previous.session.revokedAt && previous.session.expiresAt > new Date()
          : previous.tokenHash !== tokenHash)))) {
        throw new ForbiddenError('Device is already bound to another account or channel.');
      }
      if (previous?.sessionId === sessionId && previous.tokenHash === tokenHash && !previous.revokedAt) {
        return { id: previous.id };
      }
      let pending: { notificationId: string; nextAt: Date; tries: number }[] = [];
      if (previous) {
        await tx.pushBinding.update({ where: { id: previous.id }, data: {
          revokedAt: previous.revokedAt ?? new Date(),
          androidToken: null,
          deviceId: previous.id,
          tokenHash: createHash('sha256').update(previous.id).digest('hex')
        } });
        // The update holds the same binding row lock as the dispatcher. Only
        // queued work with no provider acceptance is eligible for transfer.
        if (android && previous.sessionId === sessionId && !previous.revokedAt) {
          pending = await tx.pushAttempt.findMany({ where: { bindingId: previous.id, state: 'QUEUED' },
            select: { notificationId: true, nextAt: true, tries: true } });
        }
        await tx.pushAttempt.updateMany({
          where: { bindingId: previous.id, state: 'QUEUED' }, data: { state: 'CANCELLED' }
        });
      }
      const binding = await tx.pushBinding.create({ data: { deviceId, tokenHash, sessionId, android,
        ...(android && { androidToken: protectAndroidToken(token, tokenHash) }) }, select: { id: true } });
      if (pending.length) await tx.pushAttempt.createMany({ data: pending.map(attempt => ({ ...attempt, bindingId: binding.id })) });
      return binding;
    }, {isolationLevel:'Serializable'}).catch(error => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) {
        throw new ConflictError('Device registration changed. Retry registration.');
      }
      throw error;
    });
    res.json({success:true,data,requestId:res.locals.requestId});
  });
  router.post('/devices/:id/receipts/:notice', async (req,res) => {
    const android = req.body?.attemptId !== undefined;
    if (!req.user!.sessionId || (android ? !androidPushEnabled() : !localExercise())) throw new ForbiddenError();
    if (![req.params.id, req.params.notice, ...(android ? [req.body.attemptId] : [])].every(id => uuid.safeParse(id).success)) {
      throw new NotFoundError();
    }
    const where = { bindingId: req.params.id, notificationId: req.params.notice,
      ...(android && { id: req.body.attemptId as string }),
      binding: { sessionId: req.user!.sessionId, revokedAt: null, android },
      notification: { recipientId: req.user!.id, OR: [{ incidentId: { not: null } }, await noticeScope(db(), req.user!)] } };
    const updated = await db().pushAttempt.updateMany({ where: { ...where,
      state: { in: android ? ['PROVIDER_ACCEPTED', 'UNCONFIRMED'] : ['PROVIDER_ACCEPTED'] } },
      data: { state: 'DEVICE_REPORTED', deliveredAt: new Date() } });
    if (!updated.count) {
      const attempt = await db().pushAttempt.findFirst({ where, select: { state: true } });
      if (android && attempt?.state === 'QUEUED') throw new ConflictError('The push attempt is still pending.');
      if (attempt?.state !== 'DEVICE_REPORTED') throw new NotFoundError();
    }
    res.json({success:true,data:{state:'DEVICE_REPORTED',synthetic:!android},requestId:res.locals.requestId});
  });
  router.delete('/devices/:id', revokeDevice);
  router.post('/devices/:id/revoke', revokeDevice);
  async function revokeDevice(req: import('express').Request, res: import('express').Response) {
    if (!req.user!.sessionId) throw new ForbiddenError();
    const id = uuid.safeParse(req.params.id);
    if (!id.success) throw new NotFoundError();
    await db().$transaction(async tx => {
      const binding = await tx.pushBinding.findFirst({ where: { id: id.data, sessionId: req.user!.sessionId }, select: { id: true } });
      if (!binding) throw new NotFoundError();
      await tx.pushBinding.update({ where: { id: binding.id }, data: { revokedAt: new Date(), androidToken: null } });
      await tx.pushAttempt.updateMany({where:{bindingId:id.data,state:'QUEUED'},data:{state:'CANCELLED'}});
    });
    res.status(204).end();
  }
  router.post('/:id/:action', async (req,res) => {
    const {id,action} = req.params;
    if (!uuid.safeParse(id).success || !['open','acknowledge'].includes(action)) throw new NotFoundError();
    const record = await db().$transaction(async tx => {
      const where = { ...await noticeScope(tx, req.user!), id };
      const row = await tx.nearbyNotification.findFirst({ where, include:{communication:true} });
      if (!row) throw new NotFoundError();
      const now = new Date();
      const alreadyRecorded = action === 'acknowledge' ? row.acknowledgedAt : row.openedAt;
      if (!alreadyRecorded && row.communication!.expiresAt <= now) throw new ConflictError('This notification expired.');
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

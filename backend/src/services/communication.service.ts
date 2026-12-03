import { communityDeployment } from './communityDeployment.js';
import { activeGrant, jurisdictionScope, staffRole } from './jurisdiction.service.js';
import { distanceKm } from '../utils/distance.js';
import { createHash } from 'node:crypto';
import { Prisma, type PrismaClient, type CommunicationEvent } from '@prisma/client';
import type { AuthUser } from '../types/auth.types.js';
import { androidPushEnabled, sendAndroidPush } from '../integrations/push/android.js';

export const communicationEnabled = () => process.env.COMMUNICATION_ENABLED === 'true' || !!communityDeployment();
export const localExercise = () => process.env.RESQ_LOCAL_DEMO === 'true' && process.env.NODE_ENV !== 'production';
function currentPublication(alert: { status: string; revision: number; expiresAt: Date } | null,
  revision: number | null, now: Date) {
  return alert?.status === 'PUBLISHED' && alert.revision === revision && alert.expiresAt > now;
}

const active = ['ASSIGNED', 'DISPATCHED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'] as const;
type Tx = Prisma.TransactionClient;
export type NoticeDestination = { kind: 'CASE' | 'INCIDENT' | 'ASSIGNMENT' | 'GROUND_REPORT' | 'PENALTY' | 'COMMUNITY_MATCH' | 'COMMUNITY_REQUEST' | 'POLL' | 'RELIEF'; id: string };
type Audience = ({ admin: true } | { owner: string } | { assignment: string } | { warning: string; revision:number }) & {
  destination?: NoticeDestination;
};

export async function queueNotice(tx: Tx, source: string, kind: string, audience: Audience, priority = 1, expiresAt?: Date, sourceIncidentId?: string) {
  if (!communicationEnabled()) return;
  if ('admin' in audience && !localExercise() && !sourceIncidentId) return;
  const target = 'admin' in audience ? 'ADMIN' : 'owner' in audience ? 'OWNER' : 'warning' in audience ? 'WARNING' : 'TEAM';
  const ownerId = 'owner' in audience ? audience.owner : undefined;
  const assignmentId = 'assignment' in audience ? audience.assignment : undefined;
  const destination = audience.destination;
  const eventKey = createHash('sha256').update(JSON.stringify([source, kind, target, ownerId, assignmentId])).digest('hex');
  await tx.communicationEvent.upsert({ where: { eventKey }, update: {}, create: {
    eventKey, kind, sourceIncidentId, audience: target, ownerId, assignmentId, priority,
    destinationKind: destination?.kind, destinationId: destination?.id,
    ...('warning' in audience && {warningId:audience.warning,warningRevision:audience.revision}),
    synthetic: localExercise(), expiresAt: expiresAt ?? new Date(Date.now() + (priority === 3 ? 30 : 1440) * 60000)
  } });
}

export async function noticeScope(db: Tx, user: AuthUser): Promise<Prisma.NearbyNotificationWhereInput> {
  const audience: Prisma.CommunicationEventWhereInput = user.role === 'ADMIN' && localExercise()
    ? { OR: [{ audience: 'ADMIN' }, { audience: 'OWNER', ownerId: user.id }] }
    : staffRole(user) && !localExercise()
      ? { OR: [{ audience: 'OWNER', ownerId: user.id }, { audience: 'ADMIN',
        sourceIncident: await jurisdictionScope(db, user, 'NOTIFY') }] }
    : user.role === 'RESPONDER' && user.rescueTeamId
      ? { OR: [{ audience: 'TEAM', assignment: { rescueTeamId: user.rescueTeamId, status: { in: [...active] } } },
        { audience: 'OWNER', ownerId: user.id, destinationKind: 'CASE' }] }
      : user.role === 'CITIZEN' ? { OR:[{audience:'OWNER',ownerId:user.id},{audience:'WARNING'}] } : {audience:'OWNER',ownerId:user.id};
  return { recipientId: user.id,
    OR: [{communication: {kind: {not: 'GROUND_REPORT_SUBMITTED'}}}, {recipient: {demoGroundReviewer: true}}],
    communication: { ...audience, synthetic: localExercise() } };
}

function audienceFilter(event: CommunicationEvent, teamId?: string, jurisdictionKey?: string | null, now = new Date()): Prisma.UserWhereInput {
  if (event.audience === 'OWNER') return { id: event.ownerId ?? '' };
  if (event.audience === 'ADMIN' && event.synthetic) return { role: 'ADMIN', ...(event.kind === 'GROUND_REPORT_SUBMITTED' && {demoGroundReviewer: true}) };
  if (event.audience === 'ADMIN' && jurisdictionKey) {
    return { OR: (['ADMIN', 'OPERATOR'] as const).map(role => ({
      role, jurisdictionGrants: { some: { role, jurisdictionKey, permission: 'NOTIFY', ...activeGrant(now) } }
    })) };
  }
  if (event.audience === 'WARNING' && event.warningId) return {role:'CITIZEN',OR:[
    {nearbyPosition:{expiresAt:{gt:event.createdAt}}},{nearbyNotifications:{some:{communication:{warningId:event.warningId}}}}
  ]};
  if (event.audience === 'TEAM' && teamId) return { role: 'RESPONDER', rescueTeamId: teamId };
  return { id: '' };
}

export async function processCommunication(db: PrismaClient, now = new Date()) {
  if (localExercise()) {
    // The exercise retention window bounds history without deleting operational records.
    const cutoff = new Date(now.getTime() - 90 * 86400000);
    const aged = await db.communicationEvent.findMany({where:{synthetic:true,expiresAt:{lt:cutoff}},take:100,select:{id:true}});
    if (aged.length) await db.communicationEvent.deleteMany({where:{id:{in:aged.map(e=>e.id)}}});
  }
  const candidates = await db.communicationEvent.findMany({ where: {
    processedAt: null, synthetic: localExercise(),
    OR: [{ synthetic: true }, { audience: { not: 'ADMIN' } },
      { sourceIncident: { jurisdictionKey: { not: null } } }, { expiresAt: { lte: now } }]
  },
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }], take: 25, select: { id: true } });
  for (const { id } of candidates) await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM communication_events WHERE id = ${id} FOR UPDATE`;
    const event = await tx.communicationEvent.findUnique({ where: { id }, include: { assignment: true, warning: { include: { alert: { select: { status: true, revision: true, expiresAt: true, areaAssessment: { select: { id: true } } } } } }, sourceIncident: { select: { jurisdictionKey: true } } } });
    if (!event || event.processedAt) return;
    const team = event.assignment && active.some(s => s === event.assignment!.status) ? event.assignment.rescueTeamId : undefined;
    const superseded = event.warning?.status === 'PUBLISHED' &&
      !currentPublication(event.warning.alert, event.warningRevision, now);
    const candidates = event.expiresAt <= now || superseded ? [] : await tx.user.findMany({
      where: { AND: [audienceFilter(event, team, event.sourceIncident?.jurisdictionKey, now), { isActive: true, createdAt: { lte: event.createdAt },
        ...(event.lastUserId && { id: { gt: event.lastUserId } }) }] }, orderBy: { id: 'asc' }, take: 100, select: { id: true, ...(event.warning && {nearbyPosition:true}) }
    });
    let users = candidates;
    if (event.warning && event.warningId) {
      const previous = await tx.nearbyNotification.findMany({where:{recipientId:{in:candidates.map(c=>c.id)},communication:{warningId:event.warningId}},
        distinct:['recipientId'],select:{recipientId:true}});
      const reached = new Set(previous.map(r=>r.recipientId));
      const snapshot = event.warning.snapshot as {latitude:number;longitude:number;radiusKm:number};
      users = candidates.filter(c => reached.has(c.id) || (event.warning!.status === 'PUBLISHED' && c.nearbyPosition &&
        c.nearbyPosition.expiresAt > now && c.nearbyPosition.capturedAt <= event.createdAt &&
        distanceKm(snapshot.latitude,snapshot.longitude,c.nearbyPosition.latitude,c.nearbyPosition.longitude) +
          c.nearbyPosition.accuracyMeters / 1000 <= snapshot.radiusKm));
    }
    if (users.length) {
      await tx.nearbyNotification.createMany({ data: users.map(user => ({ communicationId: id, recipientId: user.id, createdAt:event.createdAt })), skipDuplicates: true });
      if (event.expiresAt > now && !event.warning?.alert.areaAssessment) {
        const rows = await tx.nearbyNotification.findMany({ where: { communicationId: id, recipientId: { in: users.map(u => u.id) } },
          select: { id: true, recipientId: true } });
        await enqueuePush(tx, rows, now);
      }
    }
    await tx.communicationEvent.update({ where: { id }, data: candidates.length < 100 ? { processedAt: now } : { lastUserId: candidates[99].id } });
  });
}

export async function enqueuePush(tx: Tx, rows: { id: string; recipientId: string }[], now: Date) {
  if (!communicationEnabled() || (!localExercise() && !androidPushEnabled()) || !rows.length) return;
  const bindings = await tx.pushBinding.findMany({ where: { revokedAt: null, session: {
    userId: { in: rows.map(r => r.recipientId) }, revokedAt: null, expiresAt: { gt: now }
  }, ...(!localExercise() ? { android: true } :
    !androidPushEnabled() ? { android: false } : {}) }, select: { id: true, session: { select: { userId: true } } } });
  const data = rows.flatMap(r => bindings.filter(b => b.session.userId === r.recipientId)
    .map(b => ({ notificationId: r.id, bindingId: b.id })));
  if (data.length) await tx.pushAttempt.createMany({ data, skipDuplicates: true });
}

export interface ExercisePushProvider {
  accept(input: { tokenHash: string; idempotencyKey: string; payload: { type: 'INBOX_CHANGED' } }): Promise<'ACCEPTED' | 'INVALID_TOKEN' | 'TRANSIENT'>;
}
export const exercisePushProvider: ExercisePushProvider = { async accept() { return 'ACCEPTED'; } };

export async function processPush(db: PrismaClient, provider: ExercisePushProvider = exercisePushProvider, clock?: Date,
  androidSender = sendAndroidPush) {
  const android = androidPushEnabled();
  const exercise = localExercise();
  if (!exercise && !android) return;
  const jobs = await db.pushAttempt.findMany({ where: { state: 'QUEUED', nextAt: { lte: clock ?? new Date() },
    ...(!exercise ? { binding: { android: true } } : !android ? { binding: { android: false } } : {}) }, orderBy: [{ nextAt: 'asc' }, { id: 'asc' }],
    take: 50, select: { id: true, bindingId: true } });
  for (const { id, bindingId } of jobs) await db.$transaction(async tx => {
    // Rotation and revocation acquire the binding before cancelling its attempts.
    await tx.$queryRaw`SELECT id FROM push_bindings WHERE id = ${bindingId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM push_attempts WHERE id = ${id} FOR UPDATE`;
    const job = await tx.pushAttempt.findUnique({ where: { id }, include: {
      binding: { include: { session: { include: { user: true } } } },
      notification: { include: { communication: true, event: { include: { incident: { select: { status: true } } } } } }
    } });
    const now = clock ?? new Date();
    if (!job || job.state !== 'QUEUED' || job.nextAt > now) return;
    const { binding, notification } = job;
    if (binding.android ? !android : !exercise) return;
    const { session } = binding;
    const expiry = notification.communication?.expiresAt ?? notification.event?.expiresAt;
    let state = 'CANCELLED';
    let nextAt: Date | undefined;
    let acceptedAt: Date | undefined;
    let providerMessageId: string | undefined;
    let retrySeconds = 0;
    let result: string | undefined;
    const communication = notification.communication;
    const maySend = communication?.kind !== 'AREA_WARNING_PUBLISHED' || (!!communication.warningId && currentPublication(
      await tx.disasterAlert.findUnique({ where: { id: communication.warningId },
        select: { status: true, revision: true, expiresAt: true } }), communication.warningRevision, now));
    if (!expiry || expiry <= now) state = 'EXPIRED';
    else if (maySend && !binding.revokedAt && (!binding.android || binding.androidToken) && !session.revokedAt && session.expiresAt > now && session.user.isActive &&
      session.userId === notification.recipientId && session.role === session.user.role &&
      (notification.communication ? await tx.nearbyNotification.count({ where: { id: notification.id, ...await noticeScope(tx, session.user) } })
        : session.role === 'CITIZEN' && notification.event && !['REJECTED','RESOLVED','DUPLICATE'].includes(notification.event.incident.status))) {
      if (binding.androidToken) {
        try {
          const outcome = await androidSender({ encrypted: binding.androidToken, tokenHash: binding.tokenHash,
            bindingId, noticeId: notification.id, attemptId: id, expiresAt: expiry,
            nearby: notification.incidentId !== null });
          switch (outcome.state) {
            case 'PROVIDER_ACCEPTED': result = 'ACCEPTED'; providerMessageId = outcome.providerMessageId; break;
            case 'INVALID_DESTINATION': result = 'INVALID_TOKEN'; break;
            case 'RETRY_PENDING': result = 'TRANSIENT'; retrySeconds = outcome.retryAfterSeconds; break;
            default: result = outcome.state;
          }
        } catch { result = 'REJECTED'; }
      } else {
        try { result = await provider.accept({ tokenHash: binding.tokenHash, idempotencyKey: id, payload: { type: 'INBOX_CHANGED' } }); }
        catch { result = 'TRANSIENT'; }
      }
      const observedAt = clock ?? new Date();
      state = result === 'ACCEPTED' ? 'PROVIDER_ACCEPTED' : result === 'UNCONFIRMED' || result === 'EXPIRED' ? result : 'FAILED';
      if (result === 'ACCEPTED') acceptedAt = observedAt;
      if (result === 'TRANSIENT' && job.tries < 3) {
        const retryAt = new Date(observedAt.getTime() + Math.max(retrySeconds, [60, 300, 900][job.tries]) * 1000);
        if (retryAt < expiry) {
          state = 'QUEUED';
          nextAt = retryAt;
        }
      }
      if (result === 'INVALID_TOKEN') {
        await tx.pushBinding.update({ where: { id: binding.id }, data: { revokedAt: observedAt, androidToken: null } });
        await tx.pushAttempt.updateMany({
          where: { bindingId, id: { not: id }, state: 'QUEUED' }, data: { state: 'CANCELLED' }
        });
      }
    }
    await tx.pushAttempt.update({ where: { id }, data: { state, tries: { increment: result ? 1 : 0 },
      ...(providerMessageId && { providerMessageId }),
      ...(acceptedAt && { acceptedAt }),
      ...(nextAt && { nextAt }) } });
  }, { timeout: 12000 });
}

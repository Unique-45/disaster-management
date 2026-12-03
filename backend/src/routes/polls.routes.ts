import { createHmac } from 'node:crypto';
import type { CommunityPoll, Prisma, PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { jurisdictionScope, lockStaffGrant } from '../services/jurisdiction.service.js';
import { communicationEnabled, queueNotice } from '../services/communication.service.js';
import { ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const hourMs = 3600000;
const ballotRetentionMs = 30 * 24 * hourMs;
const audienceLimit = 100;
const id = z.string().uuid();
const jurisdictionKey = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const createPoll = z.object({
  requestId: id, jurisdiction: jurisdictionKey,
  title: z.string().trim().min(3).max(100),
  purpose: z.string().trim().min(10).max(500),
  options: z.array(z.string().trim().min(1).max(80)).min(2).max(6).refine(
    values => new Set(values.map(value => value.toLowerCase())).size === values.length),
  durationHours: z.number().int().min(1).max(168)
}).strict();
const publication = z.object({
  action: z.enum(['OPEN', 'CLOSE', 'CANCEL']),
  reason: z.string().trim().min(5).max(500)
}).strict();
const ballot = z.object({ option: z.number().int().min(0).max(5), consent: z.literal(true) }).strict();

function pollsKey() {
  const secret = process.env.RESQ_POLLS_KEY ?? '';
  if (!communicationEnabled() || !/^[A-Fa-f0-9]{64}$/.test(secret)) {
    throw new ServiceUnavailableError('Community polls are unavailable.');
  }
  return Buffer.from(secret, 'hex');
}

function keyCheck(key: Buffer, pollId: string) {
  return createHmac('sha256', key).update(JSON.stringify(['poll-key-check', pollId])).digest('hex');
}

function ballotToken(key: Buffer, poll: CommunityPoll, citizenId: string) {
  if (poll.voteKeyCheck !== keyCheck(key, poll.id)) throw new ServiceUnavailableError('This poll is temporarily unavailable.');
  return createHmac('sha256', key).update(JSON.stringify(['poll-ballot', poll.id, citizenId])).digest('hex');
}

function status(poll: CommunityPoll, now: Date) {
  return poll.status === 'OPEN' && poll.closesAt! <= now ? 'EXPIRED' : poll.status;
}

function preview(poll: CommunityPoll, now: Date) {
  const { id, jurisdictionKey, title, purpose, options, closesAt, closedAt, durationHours } = poll;
  return { id, jurisdictionKey, title, purpose, options, closesAt, closedAt, durationHours, status: status(poll, now) };
}

function validAudience(now: Date): Prisma.CommunityPollEnrollmentWhereInput {
  return { consentedAt: { lte: now }, expiresAt: { gt: now }, revokedAt: null };
}

function enrollmentScope(db: PrismaClient | Prisma.TransactionClient, citizenId: string, now: Date) {
  return db.communityPollEnrollment.findMany({ where: { citizenId, ...validAudience(now) }, select: { jurisdictionKey: true } });
}

export async function canOpenPollNotice(db: PrismaClient, citizenId: string, pollId: string) {
  try { pollsKey(); } catch { return false; }
  const now = new Date();
  const scopes = await enrollmentScope(db, citizenId, now);
  return Boolean(await db.communityPoll.count({ where: { id: pollId, status: 'OPEN', closesAt: { gt: now },
    jurisdictionKey: { in: scopes.map(scope => scope.jurisdictionKey) } } }));
}

export async function purgeExpiredPollVotes(db: PrismaClient, now = new Date()) {
  const cutoff = new Date(now.getTime() - ballotRetentionMs);
  const expired = await db.communityPoll.findMany({ take: 50, select: { id: true }, where: {
    OR: [{ closedAt: { lte: cutoff } }, { status: 'OPEN', closesAt: { lte: cutoff } }], votes: { some: {} }
  } });
  if (expired.length) await db.communityPollVote.deleteMany({ where: { pollId: { in: expired.map(poll => poll.id) } } });
}

async function currentPoll(tx: Prisma.TransactionClient, pollId: string, write: boolean) {
  // A shared poll lock covers vote/expiry checks and excludes moderation until the vote commits.
  const lock = write ? await tx.$queryRaw<{ id: string }[]>`SELECT id FROM community_polls WHERE id = ${pollId} FOR UPDATE`
    : await tx.$queryRaw<{ id: string }[]>`SELECT id FROM community_polls WHERE id = ${pollId} FOR SHARE`;
  if (!lock.length) throw new NotFoundError();
  return tx.communityPoll.findUniqueOrThrow({ where: { id: pollId } });
}

async function results(tx: Prisma.TransactionClient, poll: CommunityPoll, now: Date) {
  const phase = status(poll, now);
  const closed = poll.closedAt ?? poll.closesAt;
  if (!['CLOSED', 'EXPIRED'].includes(phase) || !closed || now.getTime() - closed.getTime() >= ballotRetentionMs) return null;
  const groups = await tx.communityPollVote.groupBy({ where: { pollId: poll.id }, by: ['option'], _count: { _all: true } });
  // Publish no total or percentages, and withhold every option with fewer than five responses.
  return (poll.options as string[]).map((_, index) => {
    const n = groups.find(group => group.option === index)?._count._all ?? 0;
    const floor = Math.floor(n / 5) * 5;
    return n >= 5 ? [floor, floor + 4] : null;
  });
}

export function pollsRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();
  const staff = [optionalAuthenticate, requireAuth, authorize('ADMIN')];
  const citizen = [optionalAuthenticate, requireAuth, authorize('CITIZEN')];
  router.get('/manage', ...staff, async (req, res) => {
    pollsKey();
    const scope = await jurisdictionScope(db(), req.user, 'POLL_MANAGE', false);
    const jurisdictions = [...new Set(scope.jurisdictionKey?.in)].sort();
    const selection = jurisdictionKey.optional().safeParse(req.query.jurisdiction);
    if (!selection.success) throw new ValidationError('Select a poll jurisdiction.');
    const key = selection.data ?? jurisdictions[0];
    if (selection.data && !jurisdictions.includes(selection.data)) throw new NotFoundError();
    const items = key ? await db().$transaction(async tx => {
      await lockStaffGrant(tx, req.user!, key, 'POLL_MANAGE', false);
      const rows = await tx.communityPoll.findMany({
        where: { jurisdictionKey: key }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50
      });
      return rows.map(row => preview(row, new Date()));
    }) : [];
    res.json({ success: true, data: { items, jurisdictions }, requestId: res.locals.requestId });
  });
  router.post('/manage', ...staff, async (req, res) => {
    pollsKey();
    const parsed = createPoll.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Check the poll question, purpose, distinct options and duration.');
    const user = req.user!;
    const { jurisdiction, requestId, title, purpose, options, durationHours } = parsed.data;
    const result = await db().$transaction(async tx => {
      await lockStaffGrant(tx, user, jurisdiction, 'POLL_MANAGE', false);
      // Serialize drafts for this author so simultaneous identical submissions share one receipt.
      const actor = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM users
        WHERE id = ${user.id} AND role = 'ADMIN' AND isActive = 1 FOR UPDATE`;
      if (!actor.length) throw new ForbiddenError();
      const existing = await tx.communityPoll.findUnique({ where: { createdBy_requestId: { createdBy: user.id, requestId } } });
      if (existing) {
        if (existing.jurisdictionKey !== jurisdiction || existing.title !== title || existing.purpose !== purpose ||
          JSON.stringify(existing.options) !== JSON.stringify(options) || existing.durationHours !== durationHours) {
          throw new ConflictError('This request ID was already used for a different draft.');
        }
        return { record: existing, created: false };
      }
      const record = await tx.communityPoll.create({ data: { requestId, title, purpose, options, durationHours, createdBy: user.id,
        jurisdictionKey: jurisdiction, changes: { create: { actorId: user.id, action: 'CREATE', reason: 'Draft created' } } } });
      return { record, created: true };
    });
    res.status(result.created ? 201 : 200).json({ success: true, data: preview(result.record, new Date()), requestId: res.locals.requestId });
  });
  router.get('/manage/:id', ...staff, async (req, res) => {
    pollsKey();
    const pollId = id.safeParse(req.params.id);
    if (!pollId.success) throw new NotFoundError();
    const user = req.user!;
    const data = await db().$transaction(async tx => {
      const poll = await currentPoll(tx, pollId.data, false);
      await lockStaffGrant(tx, user, poll.jurisdictionKey, 'POLL_MANAGE', false);
      const now = new Date();
      const history = await tx.communityPollChange.findMany({ where: { pollId: poll.id },
        orderBy: { revision: 'asc' }, select: { actorId: true, reason: true, action: true, createdAt: true } });
      return { ...preview(poll, now), history, results: await results(tx, poll, now), canPublish: user.id !== poll.createdBy };
    });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  router.post('/manage/:id/actions', ...staff, async (req, res) => {
    const key = pollsKey();
    const pollId = id.safeParse(req.params.id);
    const parsed = publication.safeParse(req.body);
    if (!pollId.success) throw new NotFoundError();
    if (!parsed.success) throw new ValidationError('Select a moderation action and give a reason.');
    const { action, reason } = parsed.data;
    const user = req.user!;
    const data = await db().$transaction(async tx => {
      const poll = await currentPoll(tx, pollId.data, true);
      await lockStaffGrant(tx, user, poll.jurisdictionKey, 'POLL_MANAGE', false);
      if (action === 'OPEN' && user.id === poll.createdBy) throw new ForbiddenError('An independent poll administrator must publish this draft.');
      const now = new Date();
      const current = status(poll, now);
      const next = action === 'OPEN' ? 'OPEN' : action === 'CLOSE' ? 'CLOSED' : 'CANCELLED';
      const last = await tx.communityPollChange.findFirst({ where: { pollId: poll.id }, orderBy: { revision: 'desc' } });
      if (poll.status === next && last?.action === action && last.actorId === user.id && last.reason === reason) return preview(poll, now);
      if (!(action === 'OPEN' && current === 'DRAFT') && !(action === 'CLOSE' && current === 'OPEN') &&
          !(action === 'CANCEL' && ['DRAFT', 'OPEN'].includes(current))) throw new ConflictError('This action is unavailable for the poll state.');
      const closesAt = action === 'OPEN' ? new Date(now.getTime() + poll.durationHours * hourMs) : poll.closesAt;
      if (action === 'OPEN') {
        const roster = await tx.communityPollEnrollment.findMany({ where: {
          jurisdictionKey: poll.jurisdictionKey, ...validAudience(now)
        }, take: audienceLimit + 1, select: { citizenId: true } });
        if (!roster.length || roster.length > audienceLimit) {
          throw new ConflictError('This jurisdiction needs an active audience of 1–100 consenting citizens.');
        }
        for (const { citizenId } of roster) {
          await queueNotice(tx, poll.id, 'COMMUNITY_POLL_OPEN', {
            owner: citizenId, destination: { kind: 'POLL', id: poll.id }
          }, 1, closesAt!);
        }
      } else {
        await tx.communicationEvent.updateMany({ where: { destinationKind: 'POLL', destinationId: poll.id, expiresAt: { gt: now } },
          data: { expiresAt: now } });
      }
      const record = await tx.communityPoll.update({ where: { id: poll.id },
        data: { status: next, closesAt, closedAt: action === 'OPEN' ? null : now,
          ...(action === 'OPEN' && { voteKeyCheck: keyCheck(key, poll.id) }),
          changes: { create: { actorId: user.id, action, reason } } } });
      return preview(record, now);
    }, { timeout: 15000 });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  router.get('/', ...citizen, async (req, res) => {
    pollsKey();
    const now = new Date();
    const scopes = await enrollmentScope(db(), req.user!.id, now);
    const cutoff = new Date(now.getTime() - ballotRetentionMs);
    const rows = await db().communityPoll.findMany({
      where: { jurisdictionKey: { in: scopes.map(scope => scope.jurisdictionKey) },
        OR: [{ status: 'OPEN', closesAt: { gt: cutoff } }, { status: 'CLOSED', closedAt: { gt: cutoff } }] },
      take: 50, orderBy: [{ closesAt: 'desc' }, { id: 'desc' }]
    });
    res.json({ success: true, data: { items: rows.map(row => preview(row, now)) }, requestId: res.locals.requestId });
  });
  router.get('/:id', ...citizen, async (req, res) => {
    const key = pollsKey();
    const pollId = id.safeParse(req.params.id);
    if (!pollId.success) throw new NotFoundError();
    const citizenId = req.user!.id;
    const data = await db().$transaction(async tx => {
      const poll = await currentPoll(tx, pollId.data, false);
      const now = new Date();
      const eligible = (await enrollmentScope(tx, citizenId, now)).some(scope => scope.jurisdictionKey === poll.jurisdictionKey);
      const end = poll.closedAt ?? poll.closesAt;
      if (!eligible || !['OPEN', 'CLOSED'].includes(poll.status) || !end || now.getTime() - end.getTime() >= ballotRetentionMs) {
        throw new NotFoundError();
      }
      const voterToken = ballotToken(key, poll, citizenId);
      const voted = Boolean(await tx.communityPollVote.count({ where: { pollId: poll.id, voterToken } }));
      return { ...preview(poll, now), voted, results: await results(tx, poll, now) };
    });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  router.post('/:id/vote', ...citizen, async (req, res) => {
    const key = pollsKey();
    const pollId = id.safeParse(req.params.id);
    const parsed = ballot.safeParse(req.body);
    if (!pollId.success) throw new NotFoundError();
    if (!parsed.success) throw new ValidationError('Choose a response and consent to recording it.');
    const { option } = parsed.data;
    const citizenId = req.user!.id;
    const data = await db().$transaction(async tx => {
      const poll = await currentPoll(tx, pollId.data, false);
      const enrollment = await tx.$queryRaw<{ citizenId: string }[]>`SELECT citizenId FROM community_poll_enrollments
        WHERE citizenId = ${citizenId} AND jurisdictionKey = ${poll.jurisdictionKey}
        AND revokedAt IS NULL AND consentedAt <= UTC_TIMESTAMP(3) AND expiresAt > UTC_TIMESTAMP(3) FOR SHARE`;
      if (!enrollment.length || ['DRAFT', 'CANCELLED'].includes(poll.status)) throw new NotFoundError();
      if (option >= (poll.options as string[]).length) throw new ValidationError('Choose a listed response.');
      const voterToken = ballotToken(key, poll, citizenId);
      const identity = { pollId: poll.id, voterToken };
      if (status(poll, new Date()) === 'OPEN') {
        await tx.communityPollVote.createMany({ data: [{ ...identity, option }], skipDuplicates: true });
      }
      const saved = await tx.communityPollVote.findUnique({ where: { pollId_voterToken: identity } });
      if (saved?.option !== option) throw new ConflictError(saved ? 'A different response was already recorded.' : 'Voting has closed.');
      return { voted: true };
    }, { isolationLevel: 'ReadCommitted' });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  return router;
}

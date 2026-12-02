import { sealEvidence, openEvidence } from '../services/exerciseEvidence.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { CommunityCategory, CommunityKind, CommunityStatus, Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../utils/errors.js';

const uuid = z.string().uuid();
const listingInput = z.object({
  clientSubmissionId: uuid.optional(),
  incidentId: uuid.optional(),
  nearbyNotificationId: uuid.optional(),
  kind: z.nativeEnum(CommunityKind),
  category: z.nativeEnum(CommunityCategory),
  description: z.string().trim().min(5).max(500),
  area: z.string().trim().min(2).max(120),
  quantity: z.number().int().positive().max(1000).optional()
}).strict().refine(data => !data.incidentId || !data.nearbyNotificationId);
const matchInput = z.object({ requestId: uuid, offerId: uuid, incidentId: uuid.optional() }).strict();
const reason = z.string().trim().min(4).max(500);
const transitionInput = z.object({
  action: z.enum(['ACCEPT', 'START', 'SUBMIT_COMPLETION', 'CONFIRM_FULFILLMENT', 'RECORD_ALTERNATIVE_EVIDENCE', 'UNABLE_TO_VERIFY', 'VERIFY', 'REJECT']),
  reviewerId: uuid.optional(),
  citizenReason: reason.optional(),
  reason: reason.optional()
}).strict();

const policy = 'faculty-assistance-v1';
const pointsPerContribution = 25;
const listingFields = {
  id: true, kind: true, category: true, description: true, area: true, quantity: true, status: true, createdAt: true, incidentId: true,
  requestMatch: { select: { id: true } }, offerMatch: { select: { id: true } }
} satisfies Prisma.CommunityListingSelect;

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ValidationError('Check the community assistance fields and try again.');
  return result.data;
}

function send(res: Response, data: unknown, status = 200) {
  res.status(status).json({ success: true, data, requestId: res.locals.requestId });
}

function publicListing<T extends { incidentId: string | null }>(item: T, admin: boolean) {
  const { incidentId, ...fields } = item;
  return { ...fields, linkedEmergency: incidentId !== null, ...(admin ? { incidentId } : {}) };
}

function lockedMatch(client: Prisma.TransactionClient, id: string) {
  return client.$queryRaw`SELECT "id" FROM "community_matches" WHERE "id" = ${id} FOR UPDATE`;
}

function matchTransition(action: z.infer<typeof transitionInput>['action']) {
  switch (action) {
    case 'ACCEPT': return { from: CommunityStatus.MATCHED, to: CommunityStatus.ACCEPTED, role: 'offer' } as const;
    case 'START': return { from: CommunityStatus.ACCEPTED, to: CommunityStatus.IN_PROGRESS, role: 'offer' } as const;
    case 'SUBMIT_COMPLETION': return { from: CommunityStatus.IN_PROGRESS, to: CommunityStatus.COMPLETION_SUBMITTED, role: 'offer' } as const;
    case 'CONFIRM_FULFILLMENT': return { from: CommunityStatus.COMPLETION_SUBMITTED, to: CommunityStatus.FULFILLMENT_CONFIRMED, role: 'request' } as const;
    case 'RECORD_ALTERNATIVE_EVIDENCE': return { from: CommunityStatus.COMPLETION_SUBMITTED, to: CommunityStatus.ALTERNATIVE_EVIDENCE_REVIEW, role: 'admin' } as const;
    case 'UNABLE_TO_VERIFY': return { from: null, to: CommunityStatus.UNABLE_TO_VERIFY, role: 'admin' } as const;
    case 'VERIFY': return { from: CommunityStatus.FULFILLMENT_CONFIRMED, to: CommunityStatus.VERIFIED, role: 'admin' } as const;
    case 'REJECT': return { from: null, to: CommunityStatus.REJECTED, role: 'admin' } as const;
  }
}

export function createCommunityRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();
  const citizen = [optionalAuthenticate, requireAuth, authorize('CITIZEN')];
  const admin = [optionalAuthenticate, requireAuth, authorize('ADMIN')];

  router.get('/listings', optionalAuthenticate, requireAuth, authorize('CITIZEN', 'ADMIN'), async (req, res) => {
    const user = req.user!;
    const items = await db().communityListing.findMany({
      where: user.role === 'CITIZEN' ? { ownerId: user.id } : {},
      select: listingFields,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100
    });
    send(res, { items: items.map(item => publicListing(item, user.role === 'ADMIN')) });
  });

  router.post('/listings', ...citizen, async (req, res) => {
    const { incidentId: ownerIncidentId, nearbyNotificationId, clientSubmissionId, ...input } = parse(listingInput, req.body);
    const ownerId = req.user!.id;
    const result = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${ownerId} FOR UPDATE`;
      const notification = nearbyNotificationId ? await tx.nearbyNotification.findFirst({
        where: { id: nearbyNotificationId, recipientId: ownerId },
        select: {
          incidentId: true, openedAt: true, response: true,
          event: { select: { expiresAt: true, incident: { select: { status: true } } } }
        }
      }) : null;
      if (nearbyNotificationId && (!notification?.event || input.kind !== 'OFFER')) {
        throw new NotFoundError('The nearby emergency is unavailable for this listing.');
      }
      const incidentId = ownerIncidentId ?? notification?.incidentId ?? null;
      if (clientSubmissionId) {
        const prior = await tx.communityListing.findUnique({
          where: { ownerId_clientSubmissionId: { ownerId, clientSubmissionId } }, select: listingFields
        });
        if (prior) {
          if (prior.kind !== input.kind || prior.category !== input.category ||
              prior.description !== input.description || prior.area !== input.area ||
              prior.quantity !== (input.quantity ?? null) || prior.incidentId !== incidentId) {
            throw new ConflictError('This assistance submission ID already has different details.');
          }
          return { item: prior, duplicate: true };
        }
      }
      if (ownerIncidentId && (input.kind !== 'REQUEST' || !await tx.incidentReport.findFirst({
        where: { id: ownerIncidentId, reporterId: ownerId, status: { notIn: ['RESOLVED', 'REJECTED', 'DUPLICATE'] } }
      }))) {
        throw new NotFoundError('The emergency is unavailable for this request.');
      }
      if (notification?.event && (!notification.openedAt || notification.response !== 'OFFERED' ||
          notification.event.expiresAt <= new Date() ||
          ['RESOLVED', 'REJECTED', 'DUPLICATE'].includes(notification.event.incident.status))) {
        throw new ConflictError('Offer to help through the open nearby emergency before adding assistance.');
      }
      const item = await tx.communityListing.create({
        data: { ...input, ownerId, clientSubmissionId, incidentId }, select: listingFields
      });
      return { item, duplicate: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    send(res, { ...publicListing(result.item, false), committed:true, clientSubmissionId, duplicate: result.duplicate }, result.duplicate ? 200 : 201);
  });

  router.post('/listings/:id/cancel', ...citizen, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const result = await db().communityListing.updateMany({
      where: { id, ownerId: req.user!.id, status: 'OPEN' }, data: { status: 'CANCELLED' }
    });
    if (!result.count) throw new ConflictError('Only the owner of an open listing can cancel it.');
    send(res, { id, status: 'CANCELLED' });
  });

  router.post('/matches', ...admin, async (req, res) => {
    const input = parse(matchInput, req.body);
    const actorId = req.user!.id;
    const dbClient = db();
    const result = await dbClient.$transaction(async tx => {
      const [first, second] = [input.requestId, input.offerId].sort();
      await tx.$queryRaw`SELECT "id" FROM "community_listings" WHERE "id" = ${first} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "community_listings" WHERE "id" = ${second} FOR UPDATE`;
      const request = await tx.communityListing.findUnique({ where: { id: input.requestId } });
      const offer = await tx.communityListing.findUnique({ where: { id: input.offerId } });
      if (!request || !offer || request.kind !== 'REQUEST' || offer.kind !== 'OFFER' ||
          request.status !== 'OPEN' || offer.status !== 'OPEN' ||
          request.ownerId === offer.ownerId || request.category !== offer.category ||
          request.ownerId === actorId || offer.ownerId === actorId ||
          (request.quantity !== null && (offer.quantity ?? 0) < request.quantity)) {
        throw new ConflictError('Choose an open request and a compatible open offer from different participants.');
      }
      const anchors = new Set([input.incidentId, request.incidentId, offer.incidentId].filter(Boolean));
      if (anchors.size > 1) throw new ConflictError('Choose listings associated with the same emergency.');
      const incidentId = input.incidentId ?? request.incidentId ?? offer.incidentId;
      if (incidentId && !await tx.incidentReport.findUnique({
        where: { id: incidentId, verificationStatus: 'VERIFIED' }, select: { id: true }
      })) {
        throw new ValidationError('Verify the related incident before coordinating assistance.');
      }
      const match = await tx.communityMatch.create({
        data: { ...input, incidentId, events: { create: { actorId, status: 'MATCHED' } } },
        select: { id: true, status: true }
      });
      await tx.communityListing.updateMany({
        where: { id: { in: [input.requestId, input.offerId] } }, data: { status: 'MATCHED' }
      });
      return match;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    send(res, result, 201);
  });

  router.get('/matches/:id/history', optionalAuthenticate, requireAuth, authorize('ADMIN', 'CITIZEN'), async (req, res) => {
    const id = parse(uuid, req.params.id);
    const user = req.user!;
    const cursor = req.query.cursor === undefined ? undefined : parse(uuid, req.query.cursor);
    const where: Prisma.CommunityMatchEventWhereInput = {
      matchId: id, ...(user.role === 'CITIZEN' && {
        match: { OR: [{ request: { ownerId: user.id } }, { offer: { ownerId: user.id } }] }
      })
    };
    if (cursor && !await db().communityMatchEvent.findFirst({ where: { ...where, id: cursor }, select: { id: true } })) {
      throw new NotFoundError('Assistance history page not found.');
    }
    const items = await db().communityMatchEvent.findMany({
      where, select: { id: true, status: true, createdAt: true,
        ...(user.role === 'ADMIN' ? { actorId: true, reason: true, reviewerId: true, protectedEvidence: true } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 51,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
    });
    if (!items.length && !cursor) throw new NotFoundError('Assistance match not found.');
    const page = items.slice(0, 50);
    const visible = page.map(({ protectedEvidence, ...event }) => {
      if (event.status !== 'ALTERNATIVE_EVIDENCE_REVIEW') return event;
      const permitted = user.role === 'ADMIN' && (event.actorId === user.id || event.reviewerId === user.id);
      return { ...event, reason: permitted ? protectedEvidence
        ? openEvidence(protectedEvidence, [id, event.id, event.actorId, event.reviewerId].join('/')) : event.reason : undefined };
    });
    if (user.role === 'ADMIN' && visible.some(event => event.status === 'ALTERNATIVE_EVIDENCE_REVIEW' && event.reason)) {
      await db().caseCustodyEvent.create({ data: { matchId: id, actorId: user.id, action: 'READ_ALTERNATIVE_EVIDENCE' } });
    }
    send(res, { items: visible, nextCursor: items.length > 50 ? page.at(-1)?.id : null });
  });

  router.post('/matches/:id/actions', optionalAuthenticate, requireAuth, authorize('ADMIN', 'CITIZEN'), async (req, res) => {
    const id = parse(uuid, req.params.id);
    const input = parse(transitionInput, req.body);
    const user = req.user!;
    const step = matchTransition(input.action);
    const result = await db().$transaction(async tx => {
      await lockedMatch(tx, id);
      const match = await tx.communityMatch.findUnique({
        where: { id },
        include: { request: { select: { ownerId: true } }, offer: { select: { ownerId: true } } }
      });
      if (!match || (user.role !== 'ADMIN' && user.id !== match.request.ownerId && user.id !== match.offer.ownerId)) {
        throw new NotFoundError('Assistance match not found.');
      }
      const permitted = step.role === 'admin'
        ? user.role === 'ADMIN' && user.id !== match.request.ownerId && user.id !== match.offer.ownerId
        : user.role === 'CITIZEN' && user.id === match[step.role].ownerId;
      if (!permitted) throw new ForbiddenError('Your role in this match cannot record that action.');
      if (match.status === step.to) return { id, status: step.to };
      const exceptional = match.status === 'ALTERNATIVE_EVIDENCE_REVIEW' && input.action === 'VERIFY';
      if ((exceptional || ['RECORD_ALTERNATIVE_EVIDENCE', 'UNABLE_TO_VERIFY'].includes(input.action)) &&
          (process.env.RESQ_LOCAL_DEMO !== 'true' || process.env.NODE_ENV === 'production')) {
        throw new ForbiddenError('Alternative evidence review is exercise-only.');
      }
      if (input.action === 'RECORD_ALTERNATIVE_EVIDENCE') {
        if (!input.reviewerId || [user.id, match.request.ownerId, match.offer.ownerId].includes(input.reviewerId) ||
            !await tx.user.findFirst({ where: { id: input.reviewerId, role: 'ADMIN', isActive: true }, select: { id: true } })) {
          throw new ForbiddenError('Assign a different active Admin to review alternative evidence.');
        }
      } else if (input.reviewerId) throw new ValidationError('Assign a reviewer only when recording alternative evidence.');
      if (match.status === 'ALTERNATIVE_EVIDENCE_REVIEW') {
        const evidence = await tx.communityMatchEvent.findFirst({
          where: { matchId: id, status: 'ALTERNATIVE_EVIDENCE_REVIEW' }, select: { actorId: true, reviewerId: true }
        });
        if (!evidence || evidence.actorId === user.id || (evidence.reviewerId && evidence.reviewerId !== user.id)) {
          throw new ForbiddenError('A different Admin must review the alternative evidence.');
        }
      }
      if (['VERIFIED', 'REJECTED', 'UNABLE_TO_VERIFY'].includes(match.status) ||
          (step.from && match.status !== step.from && !exceptional) ||
          (input.action === 'UNABLE_TO_VERIFY' &&
            !['COMPLETION_SUBMITTED', 'ALTERNATIVE_EVIDENCE_REVIEW', 'FULFILLMENT_CONFIRMED'].includes(match.status))) {
        throw new ConflictError('Refresh the assistance match and use its next available action.');
      }
      if (['SUBMIT_COMPLETION', 'CONFIRM_FULFILLMENT', 'RECORD_ALTERNATIVE_EVIDENCE', 'UNABLE_TO_VERIFY', 'VERIFY', 'REJECT'].includes(input.action) && !input.reason) {
        throw new ValidationError('Record the evidence or reason for this decision.');
      }
      const eventId = randomUUID();
      const evidence = input.action === 'RECORD_ALTERNATIVE_EVIDENCE' ? {
        reviewerId: input.reviewerId, protectedEvidence: sealEvidence(input.reason!, [id, eventId, user.id, input.reviewerId].join('/'))
      } : { reason: input.reason };
      await tx.communityMatch.update({
        where: { id }, data: { status: step.to, events: { create: { id: eventId, actorId: user.id, status: step.to, ...evidence } } }
      });
      await tx.communityListing.updateMany({
        where: { id: { in: [match.requestId, match.offerId] } }, data: { status: step.to }
      });
      if (step.to === 'VERIFIED') {
        await tx.communityReward.create({
          data: { matchId: id, userId: match.offer.ownerId, reviewerId: user.id, kind: 'CREDIT', points: pointsPerContribution, policy, citizenReason: input.citizenReason, reason: input.reason! }
        });
      }
      return { id, status: step.to };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    send(res, result);
  });

  router.get('/rewards', optionalAuthenticate, requireAuth, authorize('CITIZEN', 'ADMIN'), async (req, res) => {
    const user = req.user!;
    const cursor = req.query.cursor === undefined ? undefined : parse(uuid, req.query.cursor);
    const pageSize = parse(z.coerce.number().int().min(1).max(100), req.query.limit ?? 100);
    const response = await db().$transaction(async tx => {
      const hasGroundScope = user.role==='ADMIN' && await tx.user.findFirst({
        where:{id:user.id,demoGroundReviewer:true,isActive:true},select:{id:true}});
      const owned = user.role === 'CITIZEN' ? { userId: user.id } : hasGroundScope ? {} : {groundReportId:null};
      if (cursor && !await tx.communityReward.findFirst({ where: { ...owned, id: cursor }, select: { id: true } })) {
        throw new NotFoundError('Reward history page not found.');
      }
      const rows = await tx.communityReward.findMany({
        where: owned,
        select: {
          id: true, matchId: true, groundReportId:true, originalId:true, reviewRevision:true, citizenReason: true, points: true, kind: true, policy: true, createdAt: true,
          match: { select: { offer: { select: { category: true } }, ...(user.role === 'ADMIN' ? { incidentId: true } : {}) } },
          ...(user.role === 'ADMIN' ? { reason: true, reviewerId: true } : {})
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: pageSize + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
      });
      const items = rows.slice(0, pageSize);
      const groups = await tx.communityReward.groupBy({
        by: ['kind'], where: owned, _sum: { points: true }, _count: { _all: true }
      });
      let lifetimeEarned = 0;
      let reversed = 0;
      let verifiedContributions = 0;
      for (const group of groups) {
        if (group.kind === 'CREDIT' || group.kind === 'GROUND_CREDIT') {
          lifetimeEarned += group._sum.points ?? 0;
          verifiedContributions += group._count._all;
        } else {
          reversed += Math.abs(group._sum.points ?? 0);
          verifiedContributions -= group._count._all;
        }
      }
      const pending = user.role === 'CITIZEN' ? await tx.communityMatch.count({
        where: { offer: { ownerId: user.id }, status: { in: ['COMPLETION_SUBMITTED', 'FULFILLMENT_CONFIRMED', 'ALTERNATIVE_EVIDENCE_REVIEW'] } }
      }) : null;
      return {
        items, nextCursor: rows.length > pageSize ? items.at(-1)?.id : null, lifetimeEarned, reversed, verifiedContributions, pendingContributions: pending,
        availablePoints: lifetimeEarned - reversed,
        badges: verifiedContributions >= 5 ? ['First Contribution', 'Community Ally']
          : verifiedContributions >= 1 ? ['First Contribution'] : []
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    send(res, response);
  });

  router.get('/leaderboard', ...citizen, async (req, res) => {
    const userId = req.user!.id;
    const result = await db().$transaction(async tx => {
      const participants = await tx.communityReward.groupBy({
        by: ['userId'], where: { user: { isActive: true, role: 'CITIZEN', recognitionAlias: { not: null } } },
        _sum: { points: true }, orderBy: [{ _sum: { points: 'desc' } }, { userId: 'asc' }], take: 25
      });
      const aliases = await tx.user.findMany({
        where: { id: { in: participants.map(participant => participant.userId) }, recognitionAlias: { not: null } },
        select: { id: true, recognitionAlias: true }
      });
      const me = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { recognitionAlias: true } });
      const eligible = participants.filter(participant => (participant._sum.points ?? 0) > 0);
      const items = eligible.flatMap(participant => {
        const alias = aliases.find(user => user.id === participant.userId)?.recognitionAlias;
        if (!alias) return [];
        const points = participant._sum.points!;
        return [{ alias, points, rank: 1 + eligible.filter(other => (other._sum.points ?? 0) > points).length }];
      });
      return { optedIn: me.recognitionAlias !== null, ownAlias: me.recognitionAlias, items };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    send(res, result);
  });

  router.post('/leaderboard/visibility', ...citizen, async (req, res) => {
    const { optIn } = parse(z.object({ optIn: z.boolean() }).strict(), req.body);
    const userId = req.user!.id;
    if (optIn) {
      await db().user.updateMany({
        where: { id: userId, recognitionAlias: null },
        data: { recognitionAlias: `Volunteer-${randomBytes(9).toString('hex')}` }
      });
    } else {
      await db().user.update({ where: { id: userId }, data: { recognitionAlias: null } });
    }
    send(res, { optedIn: optIn });
  });

  router.post('/rewards/:matchId/reverse', ...admin, async (req, res) => {
    const matchId = parse(uuid, req.params.matchId);
    const input = parse(z.object({ reason, citizenReason: reason.optional() }).strict(), req.body);
    const reviewerId = req.user!.id;
    const reversal = await db().$transaction(async tx => {
      await lockedMatch(tx, matchId);
      const original = await tx.communityReward.findUnique({ where: { matchId_kind: { matchId, kind: 'CREDIT' } } });
      if (!original) throw new NotFoundError('No verified credit exists for this match.');
      if (reviewerId === original.reviewerId || reviewerId === original.userId) {
        throw new ForbiddenError('A different administrator must review the original credit and reason.');
      }
      return tx.communityReward.upsert({
        where: { matchId_kind: { matchId, kind: 'REVERSAL' } }, update: {},
        create: { matchId, userId: original.userId, reviewerId, kind: 'REVERSAL',
          points: -original.points, policy: original.policy, citizenReason: input.citizenReason, reason: input.reason },
        select: { id: true, matchId: true, points: true, kind: true }
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    send(res, reversal);
  });

  router.get('/team-assistance', optionalAuthenticate, requireAuth, authorize('RESPONDER'), async (req: Request, res) => {
    const team = req.user!.rescueTeamId;
    if (!team) throw new ForbiddenError('An active team is required.');
    const items = await db().communityMatch.findMany({
      where: { incident: { rescueAssignments: { some: {
        rescueTeamId: team, status: { in: ['ASSIGNED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'] }
      } } } },
      select: { id: true, incidentId: true, status: true, request: { select: { category: true, quantity: true } } },
      orderBy: { createdAt: 'desc' }, take: 100
    });
    send(res, { items });
  });

  return router;
}

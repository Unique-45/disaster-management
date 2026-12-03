import { communityDeployment, communityRecordScope, lockCommunityAdmin, requireCommunityAdmin, withinCommunityArea } from '../services/communityDeployment.js';
import { sealEvidence, openEvidence } from '../services/exerciseEvidence.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { CommunityCategory, CommunityKind, CommunityStatus, Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../utils/errors.js';
import { communicationEnabled, queueNotice } from '../services/communication.service.js';
import { distanceKm } from '../utils/distance.js';
import { activeAssignments } from '../services/jurisdiction.service.js';

const uuid = z.string().uuid();
const listingInput = z.object({
  clientSubmissionId: uuid.optional(),
  incidentId: uuid.optional(),
  shareMeetingPoint: z.boolean().optional(),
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
  action: z.enum(['ACCEPT', 'START', 'SUBMIT_COMPLETION', 'CONFIRM_FULFILLMENT', 'RECORD_ALTERNATIVE_EVIDENCE', 'UNABLE_TO_VERIFY', 'VERIFY', 'REJECT', 'DISPUTE', 'WITHDRAW', 'CANCEL_REQUEST']),
  reviewerId: uuid.optional(),
  citizenReason: reason.optional(),
  reason: reason.optional(),
  includeLocationEvidence: z.boolean().optional()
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

const positionSchema = z.object({
  latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().positive().max(100)
}).strict();

async function nearbyPosition(tx: Prisma.TransactionClient, actorId: string) {
  const row = await tx.nearbyPosition.findUnique({
    where: { userId: actorId }, select: { latitude: true, longitude: true, accuracyMeters: true, expiresAt: true, capturedAt: true }
  });
  if (!row || row.expiresAt <= new Date() || row.capturedAt > new Date()) return null;
  const parsed = positionSchema.safeParse({ latitude: row.latitude, longitude: row.longitude, accuracyMeters: row.accuracyMeters });
  return parsed.success && withinCommunityArea(parsed.data) ? parsed.data : null;
}

function meetingPoint(id: string, sealed: Uint8Array) {
  return positionSchema.parse(JSON.parse(openEvidence(sealed, 'community-meeting/' + id, 'community')));
}

function discoverableRadius() {
  const service = communityDeployment();
  if (service) return service.discoveryRadiusKm;
  const km = Number(process.env.RESQ_COMMUNITY_EXERCISE_RADIUS_KM);
  return Number.isFinite(km) && km > 0 && km <= 50 ? km : null;
}

function withinRadius(point: z.infer<typeof positionSchema>, helper: z.infer<typeof positionSchema>, radius: number) {
  return distanceKm(point.latitude, point.longitude, helper.latitude, helper.longitude) +
    (point.accuracyMeters + helper.accuracyMeters) / 1000 <= radius;
}

function lockedMatch(client: Prisma.TransactionClient, id: string) {
  return client.$queryRaw`SELECT id FROM community_matches WHERE id = ${id} FOR UPDATE`;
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
    case 'CANCEL_REQUEST': return { from: null, to: CommunityStatus.CANCELLED, role: 'request' } as const;
    case 'WITHDRAW': return { from: null, to: CommunityStatus.CANCELLED, role: 'offer' } as const;
    case 'DISPUTE': return { from: null, to: CommunityStatus.DISPUTED, role: 'request' } as const;
    case 'REJECT': return { from: null, to: CommunityStatus.REJECTED, role: 'admin' } as const;
  }
}

export function createCommunityRouter(prisma?: PrismaClient) {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const db = () => prisma ?? getPrismaClient();
  const citizen = [requireAuth, authorize('CITIZEN')];
  const admin = [requireAuth, authorize('ADMIN')];
  router.use(optionalAuthenticate, async (req, _res, next) => {
    if (communityDeployment() && req.user?.role === 'ADMIN') {
      await requireCommunityAdmin(db(), req.user.id, req.method === 'GET' ? 'READ' : 'REVIEW');
    }
    next();
  });

  router.get('/listings', requireAuth, authorize('CITIZEN', 'ADMIN'), async (req, res) => {
    const user = req.user!;
    const items = await db().communityListing.findMany({
      where: { ...communityRecordScope(), ...(user.role === 'CITIZEN' && { ownerId: user.id }) },
      select: listingFields,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100
    });
    send(res, { items: items.map(item => publicListing(item, user.role === 'ADMIN')) });
  });

  router.post('/listings', ...citizen, async (req, res) => {
    const { incidentId: ownerIncidentId, nearbyNotificationId, clientSubmissionId, shareMeetingPoint, ...input } = parse(listingInput, req.body);
    const ownerId = req.user!.id;
    const result = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${ownerId} FOR UPDATE`;
      const notification = nearbyNotificationId ? await tx.nearbyNotification.findFirst({
        where: { id: nearbyNotificationId, recipientId: ownerId },
        select: {
          incidentId: true, openedAt: true, response: true,
          event: { select: { expiresAt: true, incident: { select: { status: true, jurisdictionKey: true } } } }
        }
      }) : null;
      if (nearbyNotificationId && (!notification?.event || (communityDeployment() &&
          notification.event.incident.jurisdictionKey !== communityDeployment()?.jurisdictionKey) || input.kind !== 'OFFER')) {
        throw new NotFoundError('The nearby emergency is unavailable for this listing.');
      }
      const incidentId = ownerIncidentId ?? notification?.incidentId ?? null;
      if (clientSubmissionId) {
        const prior = await tx.communityListing.findUnique({
          where: { ownerId_clientSubmissionId: { ownerId, clientSubmissionId } }, select: { ...listingFields, meetingPoint: true }
        });
        if (prior) {
          if (prior.kind !== input.kind || prior.category !== input.category ||
              prior.description !== input.description || prior.area !== input.area ||
              prior.quantity !== (input.quantity ?? null) || prior.incidentId !== incidentId ||
              Boolean(prior.meetingPoint) !== Boolean(shareMeetingPoint)) {
            throw new ConflictError('This assistance submission ID already has different details.');
          }
          const { meetingPoint: _private, ...item } = prior;
          return { item, duplicate: true };
        }
      }
      if (ownerIncidentId && (input.kind !== 'REQUEST' || !await tx.incidentReport.findFirst({
        where: { id: ownerIncidentId, reporterId: ownerId, jurisdictionKey: communityDeployment()?.jurisdictionKey, status: { notIn: ['RESOLVED', 'REJECTED', 'DUPLICATE'] } }
      }))) {
        throw new NotFoundError('The emergency is unavailable for this request.');
      }
      if (notification?.event && (!notification.openedAt || notification.response !== 'OFFERED' ||
          notification.event.expiresAt <= new Date() ||
          ['RESOLVED', 'REJECTED', 'DUPLICATE'].includes(notification.event.incident.status))) {
        throw new ConflictError('Offer to help through the open nearby emergency before adding assistance.');
      }
      if (shareMeetingPoint && (input.kind !== 'REQUEST' || !clientSubmissionId || !discoverableRadius())) {
        throw new ValidationError('Nearby sharing needs an enabled request and a stable submission ID.');
      }
      const position = shareMeetingPoint ? await nearbyPosition(tx, ownerId) : null;
      if (shareMeetingPoint && !position) throw new ConflictError('Share a current nearby position before using nearby discovery.');
      const id = randomUUID();
      const item = await tx.communityListing.create({
        data: { id, ...input, ...communityRecordScope(), ownerId, clientSubmissionId, incidentId,
          meetingPoint: position ? sealEvidence(JSON.stringify(position), 'community-meeting/' + id, 'community') : undefined },
        select: listingFields
      });
      if (input.kind === 'REQUEST') await queueNotice(tx, id, 'COMMUNITY_REQUEST_CREATED', { owner: ownerId, destination: { kind: 'COMMUNITY_REQUEST', id } });
      const radius = discoverableRadius();
      if (position && radius && communicationEnabled()) {
        const now = new Date();
        const nearby = await tx.nearbyPosition.findMany({
          where: { userId: { not: ownerId }, expiresAt: { gt: now }, capturedAt: { lte: now },
            accuracyMeters: { gt: 0, lte: 100 },
            latitude: { gte: position.latitude - radius / 110, lte: position.latitude + radius / 110 },
            user: { isActive: true, role: 'CITIZEN', accountLifecycleState: null } },
          take: 100, orderBy: [{ capturedAt: 'desc' }, { userId: 'asc' }]
        });
        for (const helper of nearby.filter(row => withinCommunityArea(row) && withinRadius(position, row, radius))) {
          await queueNotice(tx, id, 'COMMUNITY_REQUEST_NEARBY', { owner: helper.userId });
        }
      }
      return { item, duplicate: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    send(res, { ...publicListing(result.item, false), committed:true, clientSubmissionId, duplicate: result.duplicate }, result.duplicate ? 200 : 201);
  });

  router.get('/nearby-requests', ...citizen, async (req, res) => {
    const radius = discoverableRadius();
    if (!radius) return send(res, { state: 'DISABLED', items: [] });
    const result = await db().$transaction(async tx => {
      const helper = await nearbyPosition(tx, req.user!.id);
      if (!helper) return { state: 'LOCATION_UNAVAILABLE', items: [] };
      const candidates = await tx.communityListing.findMany({
        where: { ...communityRecordScope(), kind: 'REQUEST', status: 'OPEN', ownerId: { not: req.user!.id }, meetingPoint: { not: null } },
        select: { id: true, category: true, quantity: true, createdAt: true, meetingPoint: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100
      });
      const declined = new Set((await tx.caseCustodyEvent.findMany({
        where: { actorId: req.user!.id, action: 'COMMUNITY_REQUEST_DECLINED',
          listingId: { in: candidates.map(item => item.id) } }, select: { listingId: true }
      })).map(event => event.listingId));
      return { state: 'AVAILABLE', items: candidates.filter(item =>
        !declined.has(item.id) && withinRadius(meetingPoint(item.id, item.meetingPoint!), helper, radius)
      ).map(({ meetingPoint: _private, ...item }) => item) };
    });
    send(res, result);
  });

  router.post('/nearby-requests/:id/decline', ...citizen, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const actorId = req.user!.id;
    const radius = discoverableRadius();
    if (!radius) throw new NotFoundError('Nearby assistance request unavailable.');
    await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM community_listings WHERE id = ${id} FOR UPDATE`;
      const listing = await tx.communityListing.findFirst({
        where: { id, ...communityRecordScope(), kind: 'REQUEST', status: 'OPEN', ownerId: { not: actorId } }, select: { meetingPoint: true }
      });
      const helper = await nearbyPosition(tx, actorId);
      if (!listing?.meetingPoint || !helper || !withinRadius(meetingPoint(id, listing.meetingPoint), helper, radius)) {
        throw new NotFoundError('Nearby assistance request unavailable.');
      }
      const where = { actorId, action: 'COMMUNITY_REQUEST_DECLINED', listingId: id };
      if (!await tx.caseCustodyEvent.findFirst({ where, select: { id: true } })) {
        await tx.caseCustodyEvent.create({ data: where });
      }
    }, { isolationLevel: 'ReadCommitted' });
    send(res, { id, status: 'DECLINED' });
  });

  router.post('/nearby-requests/:id/accept', ...citizen, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const helperId = req.user!.id;
    const radius = discoverableRadius();
    if (!radius) throw new ForbiddenError('Nearby community matching is unavailable.');
    const result = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM community_listings WHERE id = ${id} FOR UPDATE`;
      const listing = await tx.communityListing.findUnique({
        where: { id, ...communityRecordScope() }, include: { requestMatch: { include: { offer: { select: { ownerId: true } } } } }
      });
      if (!listing || listing.kind !== 'REQUEST' || listing.ownerId === helperId || !listing.meetingPoint) {
        throw new NotFoundError('Nearby assistance request unavailable.');
      }
      if (listing.requestMatch?.offer.ownerId === helperId) {
        return { id: listing.requestMatch.id, status: listing.requestMatch.status };
      }
      const helper = await nearbyPosition(tx, helperId);
      if (!helper || listing.status !== 'OPEN' || !withinRadius(meetingPoint(id, listing.meetingPoint), helper, radius) ||
          await tx.caseCustodyEvent.findFirst({ where: { actorId: helperId, action: 'COMMUNITY_REQUEST_DECLINED', listingId: id },
            select: { id: true } })) {
        throw new NotFoundError('Nearby assistance request unavailable.');
      }
      if (listing.incidentId && !await tx.incidentReport.findFirst({
        where: { id: listing.incidentId, jurisdictionKey: communityDeployment()?.jurisdictionKey, verificationStatus: 'VERIFIED', status: { notIn: ['RESOLVED','REJECTED','DUPLICATE'] } },
        select: { id: true }
      })) throw new ConflictError('The linked incident is unavailable for assistance.');
      const offer = await tx.communityListing.create({ data: {
        ...communityRecordScope(), ownerId: helperId, kind: 'OFFER', category: listing.category, quantity: listing.quantity,
        area: listing.area, description: 'Accepted a nearby community request.', incidentId: listing.incidentId, status: 'ACCEPTED'
      } });
      const match = await tx.communityMatch.create({
        data: { requestId: id, offerId: offer.id, incidentId: listing.incidentId, status: 'ACCEPTED',
          events: { create: { actorId: helperId, status: 'ACCEPTED' } } },
        select: { id: true, status: true }
      });
      await tx.communityListing.update({ where: { id }, data: { status: 'ACCEPTED' } });
      await queueNotice(tx, match.id, 'ASSISTANCE_ACCEPTED', { owner: listing.ownerId, destination: { kind: 'COMMUNITY_MATCH', id: match.id } });
      return match;
    }, { isolationLevel: 'ReadCommitted' });
    send(res, result);
  });

  router.get('/matches/:id/destination', ...citizen, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const data = await db().$transaction(async tx => {
      await lockedMatch(tx, id);
      const match = await tx.communityMatch.findFirst({
        where: { id, request: communityRecordScope(), offer: { ownerId: req.user!.id }, status: { in: ['ACCEPTED','IN_PROGRESS'] } },
        select: { request: { select: { id: true, meetingPoint: true, description: true, area: true } } }
      });
      if (!match?.request.meetingPoint) throw new NotFoundError('An authorized meeting point is unavailable.');
      const { latitude, longitude } = meetingPoint(match.request.id, match.request.meetingPoint);
      await tx.caseCustodyEvent.create({ data: { matchId: id, actorId: req.user!.id, action: 'READ_COMMUNITY_DESTINATION' } });
      return { latitude, longitude, area: match.request.area, description: match.request.description };
    }, { isolationLevel: 'ReadCommitted' });
    send(res, data);
  });

  router.get('/listings/:id/history', requireAuth, authorize('ADMIN', 'CITIZEN'), async (req, res) => {
    const id = parse(uuid, req.params.id);
    const user = req.user!;
    const listing = await db().communityListing.findFirst({
      where: { id, ...communityRecordScope(), ...(user.role === 'CITIZEN' && { ownerId: user.id }) },
      select: { id: true, kind: true, status: true, createdAt: true, ownerId: true }
    });
    if (!listing) throw new NotFoundError('Assistance listing unavailable.');
    const changes = await db().caseCustodyEvent.findMany({
      where: { actorId: listing.ownerId, listingId: id, action: 'COMMUNITY_LISTING_CANCELLED' },
      select: { createdAt: true }, take: 1
    });
    send(res, { status: listing.status, items: [
      { status: 'OPEN', createdAt: listing.createdAt }, ...changes.map(change => ({ ...change, status: 'CANCELLED' }))
    ] });
  });

  router.post('/listings/:id/cancel', ...citizen, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const actorId = req.user!.id;
    await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM community_listings WHERE id = ${id} FOR UPDATE`;
      const listing = await tx.communityListing.findFirst({ where: { id, ...communityRecordScope(), ownerId: actorId }, select: { status: true } });
      if (!listing) throw new ConflictError('Only the owner of an open listing can cancel it.');
      if (listing.status === 'CANCELLED') return;
      if (listing.status !== 'OPEN') throw new ConflictError('Only the owner of an open listing can cancel it.');
      await tx.communityListing.update({ where: { id }, data: { status: 'CANCELLED' } });
      await tx.caseCustodyEvent.create({ data: { actorId, listingId: id, action: 'COMMUNITY_LISTING_CANCELLED' } });
    }, { isolationLevel: 'ReadCommitted' });
    send(res, { id, status: 'CANCELLED' });
  });

  router.post('/matches', ...admin, async (req, res) => {
    const input = parse(matchInput, req.body);
    const actorId = req.user!.id;
    const dbClient = db();
    const result = await dbClient.$transaction(async tx => {
      if (communityDeployment()) await lockCommunityAdmin(tx, actorId, 'REVIEW');
      const [first, second] = [input.requestId, input.offerId].sort();
      await tx.$queryRaw`SELECT id FROM community_listings WHERE id = ${first} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM community_listings WHERE id = ${second} FOR UPDATE`;
      const request = await tx.communityListing.findUnique({ where: { id: input.requestId, ...communityRecordScope() } });
      const offer = await tx.communityListing.findUnique({ where: { id: input.offerId, ...communityRecordScope() } });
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
        where: { id: incidentId, jurisdictionKey: communityDeployment()?.jurisdictionKey, verificationStatus: 'VERIFIED' }, select: { id: true }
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
      await queueNotice(tx, match.id, 'COMMUNITY_MATCHED', { owner: request.ownerId, destination: { kind: 'COMMUNITY_MATCH', id: match.id } });
      await queueNotice(tx, match.id, 'COMMUNITY_MATCHED', { owner: offer.ownerId, destination: { kind: 'COMMUNITY_MATCH', id: match.id } });
      return match;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    send(res, result, 201);
  });

  router.get('/matches/:id/history', requireAuth, authorize('ADMIN', 'CITIZEN'), async (req, res) => {
    const id = parse(uuid, req.params.id);
    const user = req.user!;
    const cursor = req.query.cursor === undefined ? undefined : parse(uuid, req.query.cursor);
    const where: Prisma.CommunityMatchEventWhereInput = {
      matchId: id, match: {
        request: communityRecordScope(), ...(user.role === 'CITIZEN' && {
          OR: [{ request: { ownerId: user.id } }, { offer: { ownerId: user.id } }]
        })
      }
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
      if (event.status !== 'ALTERNATIVE_EVIDENCE_REVIEW') {
        return { ...event, ...(protectedEvidence && ['IN_PROGRESS', 'COMPLETION_SUBMITTED'].includes(event.status) && {
          locationEvidence: JSON.parse(openEvidence(protectedEvidence, 'community-location/' + event.id, 'community'))
        }) };
      }
      const permitted = user.role === 'ADMIN' && (event.actorId === user.id || event.reviewerId === user.id);
      return { ...event, reason: permitted ? protectedEvidence
        ? openEvidence(protectedEvidence, [id, event.id, event.actorId, event.reviewerId].join('/')) : event.reason : undefined };
    });
    if (user.role === 'ADMIN' && visible.some(event => 'locationEvidence' in event)) {
      await db().caseCustodyEvent.create({ data: { matchId: id, actorId: user.id, action: 'READ_COMMUNITY_LOCATION' } });
    }
    if (user.role === 'ADMIN' && visible.some(event => event.status === 'ALTERNATIVE_EVIDENCE_REVIEW' && event.reason)) {
      await db().caseCustodyEvent.create({ data: { matchId: id, actorId: user.id, action: 'READ_ALTERNATIVE_EVIDENCE' } });
    }
    send(res, { items: visible, nextCursor: items.length > 50 ? page.at(-1)?.id : null });
  });

  router.post('/matches/:id/actions', requireAuth, authorize('ADMIN', 'CITIZEN'), async (req, res) => {
    const id = parse(uuid, req.params.id);
    const input = parse(transitionInput, req.body);
    const user = req.user!;
    const step = matchTransition(input.action);
    const result = await db().$transaction(async tx => {
      await lockedMatch(tx, id);
      if (communityDeployment() && user.role === 'ADMIN') await lockCommunityAdmin(tx, user.id, 'REVIEW');
      const match = await tx.communityMatch.findFirst({
        where: { id, request: communityRecordScope() },
        include: { request: { select: { ownerId: true, id: true, meetingPoint: true } }, offer: { select: { ownerId: true } } }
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
      if (['VERIFIED', 'REJECTED', 'UNABLE_TO_VERIFY', 'CANCELLED'].includes(match.status) ||
          (['WITHDRAW', 'CANCEL_REQUEST'].includes(input.action) && !['MATCHED','ACCEPTED'].includes(match.status)) ||
          (input.action === 'DISPUTE' && !['COMPLETION_SUBMITTED','FULFILLMENT_CONFIRMED'].includes(match.status)) ||
          (step.from && match.status !== step.from && !exceptional) ||
          (input.action === 'UNABLE_TO_VERIFY' &&
            !['COMPLETION_SUBMITTED', 'ALTERNATIVE_EVIDENCE_REVIEW', 'FULFILLMENT_CONFIRMED', 'DISPUTED'].includes(match.status))) {
        throw new ConflictError('Refresh the assistance match and use its next available action.');
      }
      if (['SUBMIT_COMPLETION', 'CONFIRM_FULFILLMENT', 'RECORD_ALTERNATIVE_EVIDENCE', 'UNABLE_TO_VERIFY', 'VERIFY', 'REJECT', 'DISPUTE'].includes(input.action) && !input.reason) {
        throw new ValidationError('Record the evidence or reason for this decision.');
      }
      const eventId = randomUUID();
      let locationEvidence: ReturnType<typeof sealEvidence> | undefined;
      if (input.includeLocationEvidence) {
        if (!['START', 'SUBMIT_COMPLETION'].includes(input.action) || !match.request.meetingPoint) {
          throw new ValidationError('Location evidence needs an accepted task with a meeting point.');
        }
        const position = await nearbyPosition(tx, user.id);
        if (!position) throw new ConflictError('Refresh the shared nearby position or submit without location evidence.');
        const point = meetingPoint(match.request.id, match.request.meetingPoint);
        const meters = Math.round(1000 * distanceKm(point.latitude, point.longitude, position.latitude, position.longitude));
        locationEvidence = sealEvidence(JSON.stringify({ meters, accuracyMeters: position.accuracyMeters }), 'community-location/' + eventId, 'community');
      }
      const evidence = input.action === 'RECORD_ALTERNATIVE_EVIDENCE' ? {
        reviewerId: input.reviewerId, protectedEvidence: sealEvidence(input.reason!, [id, eventId, user.id, input.reviewerId].join('/'))
      } : { reason: input.reason, protectedEvidence: locationEvidence };
      await tx.communityMatch.update({
        where: { id }, data: { status: step.to, events: { create: { id: eventId, actorId: user.id, status: step.to, ...evidence } } }
      });
      await tx.communityListing.updateMany({
        where: { id: { in: [match.requestId, match.offerId] } }, data: { status: step.to }
      });
      if (communicationEnabled() && (input.action === 'ACCEPT' || input.action === 'START')) {
        const kind = input.action === 'ACCEPT' ? 'ASSISTANCE_ACCEPTED' : 'ASSISTANCE_STARTED';
        await queueNotice(tx, eventId, kind, { admin: true }, 2, undefined, match.incidentId ?? undefined);
        if (match.incidentId) {
          const assignments = await tx.rescueAssignment.findMany({
            where: { incidentId: match.incidentId, status: { in: [...activeAssignments] } },
            select: { id: true }
          });
          for (const assignment of assignments) {
            await queueNotice(tx, eventId, kind, { assignment: assignment.id }, 2, undefined, match.incidentId);
          }
        }
      }
      const other = step.role === 'offer' ? [match.request.ownerId]
        : step.role === 'request' ? [match.offer.ownerId] : [match.request.ownerId, match.offer.ownerId];
      for (const owner of other) await queueNotice(tx, eventId, 'COMMUNITY_' + step.to, { owner, destination: { kind: 'COMMUNITY_MATCH', id } });
      if (step.to === 'VERIFIED' && !exceptional) {
        const operational = communityDeployment();
        const points = operational?.assistancePoints ?? pointsPerContribution;
        if (operational && !communicationEnabled()) throw new ConflictError('Wallet notice delivery is unavailable.');
        const events = await tx.communityMatchEvent.findMany({
          where: { matchId: id, OR: [
            { status: 'COMPLETION_SUBMITTED', actorId: match.offer.ownerId },
            { status: 'FULFILLMENT_CONFIRMED', actorId: match.request.ownerId }
          ] }, select: { status: true }
        });
        if (new Set(events.map(row => row.status)).size !== 2) {
          throw new ConflictError('Completion and recipient confirmation are required before awarding the exercise credit.');
        }
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${match.offer.ownerId} FOR UPDATE`;
        const entry = await tx.communityReward.create({
          data: { matchId: id, userId: match.offer.ownerId, reviewerId: user.id, kind: 'CREDIT', points, policy: operational ? `owner-assistance-v1-${points}` : policy, citizenReason: input.citizenReason, reason: input.reason! }
        });
        await queueNotice(tx, entry.id, 'ASSISTANCE_REWARD_CREDITED', { owner: entry.userId, destination: { kind: 'COMMUNITY_MATCH', id } });
      }
      return { id, status: step.to };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    send(res, result);
  });

  router.get('/rewards', requireAuth, authorize('CITIZEN', 'ADMIN'), async (req, res) => {
    const user = req.user!;
    const cursor = req.query.cursor === undefined ? undefined : parse(uuid, req.query.cursor);
    const pageSize = parse(z.coerce.number().int().min(1).max(100), req.query.limit ?? 100);
    const response = await db().$transaction(async tx => {
      const hasGroundScope = user.role==='ADMIN' && await tx.user.findFirst({
        where:{id:user.id,demoGroundReviewer:true,isActive:true},select:{id:true}});
      const owned: Prisma.CommunityRewardWhereInput = user.role === 'CITIZEN' ? { userId: user.id }
        : communityDeployment() ? { OR: [
          { match: { request: communityRecordScope() } }, { verification: { report: communityRecordScope() } }
        ] } : hasGroundScope ? {} : { groundReportId: null };
      if (cursor && !await tx.communityReward.findFirst({ where: { ...owned, id: cursor }, select: { id: true } })) {
        throw new NotFoundError('Reward history page not found.');
      }
      const rows = await tx.communityReward.findMany({
        where: owned,
        select: {
          id: true, matchId: true, groundReportId:true, penaltyId:true, originalId:true, reviewRevision:true, citizenReason: true, points: true, kind: true, policy: true, createdAt: true,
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
      let balance = 0;
      let deducted = 0;
      let verifiedContributions = 0;
      for (const group of groups) {
        balance += group._sum.points ?? 0;
        if (group.kind === 'PENALTY_DEBIT' || group.kind === 'PENALTY_CORRECTION') {
          deducted -= group._sum.points ?? 0;
        } else if (group.kind === 'CREDIT' || group.kind === 'GROUND_CREDIT') {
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
        availablePoints: balance, deducted,
        badges: verifiedContributions >= 5 ? ['First Contribution', 'Community Ally']
          : verifiedContributions >= 1 ? ['First Contribution'] : []
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    send(res, response);
  });

  router.get('/leaderboard', ...citizen, async (req, res) => {
    const userId = req.user!.id;
    const { period } = parse(z.object({ period: z.enum(['overall', 'month']).default('overall') }).strict(), req.query);
    const now = new Date();
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const result = await db().$transaction(async tx => {
      const eligibleMonth: Prisma.CommunityRewardWhereInput = {
        createdAt: { gte: periodStart, lt: periodEnd },
        correction: null,
        // Earlier assistance reversals can exist without an originalId.
        NOT: { match: { credits: { some: { kind: 'REVERSAL' } } } },
        kind: { in: ['CREDIT', 'GROUND_CREDIT'] }
      };
      const participants = await tx.communityReward.groupBy({
        by: ['userId'], where: { ...(communityDeployment() && { OR: [
          { match: { request: communityRecordScope() } }, { verification: { report: communityRecordScope() } }
        ] }), AND: [period === 'month' ? eligibleMonth :
          { kind: { in: ['CREDIT', 'REVERSAL', 'GROUND_CREDIT', 'GROUND_REVERSAL'] } }],
        user: { isActive: true, role: 'CITIZEN', recognitionAlias: { not: null } } },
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
      return { optedIn: me.recognitionAlias !== null, ownAlias: me.recognitionAlias, items, period,
        ...(period === 'month' && { periodStart, periodEnd }) };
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
      if (communityDeployment()) await lockCommunityAdmin(tx, reviewerId, 'REVIEW');
      const original = await tx.communityReward.findFirst({
        where: { matchId, kind: 'CREDIT', match: { request: communityRecordScope() } }
      });
      if (!original) throw new NotFoundError('No verified credit exists for this match.');
      if (reviewerId === original.reviewerId || reviewerId === original.userId) {
        throw new ForbiddenError('A different administrator must review the original credit and reason.');
      }
      const reversalKey = { matchId_kind: { matchId, kind: 'REVERSAL' as const } };
      const receipt = { id: true, matchId: true, points: true, kind: true } as const;
      const previous = await tx.communityReward.findUnique({ where: reversalKey, select: receipt });
      if (!previous) {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${original.userId} FOR UPDATE`;
        const balance = await tx.communityReward.aggregate({ where: { userId: original.userId }, _sum: { points: true } });
        if ((balance._sum.points ?? 0) < original.points) throw new ConflictError('The configured correction cannot reduce the balance below zero.');
      }
      const corrected = previous ?? await tx.communityReward.create({
        data: { matchId, originalId: original.id, userId: original.userId, reviewerId, kind: 'REVERSAL',
          points: -original.points, policy: original.policy, citizenReason: input.citizenReason, reason: input.reason },
        select: receipt
      });
      await queueNotice(tx, corrected.id, 'ASSISTANCE_REWARD_REVERSED', { owner: original.userId });
      return corrected;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    send(res, reversal);
  });

  router.get('/team-assistance', requireAuth, authorize('RESPONDER'), async (req: Request, res) => {
    const team = req.user!.rescueTeamId;
    if (!team) throw new ForbiddenError('An active team is required.');
    const items = await db().communityMatch.findMany({
      where: { request: communityRecordScope(), incident: { rescueAssignments: { some: {
        rescueTeamId: team, status: { in: ['ASSIGNED', 'DISPATCHED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'] }
      } } } },
      select: { id: true, incidentId: true, status: true, request: { select: { category: true, quantity: true } } },
      orderBy: { createdAt: 'desc' }, take: 100
    });
    send(res, { items });
  });

  return router;
}

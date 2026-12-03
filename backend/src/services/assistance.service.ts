import { Prisma, AssistanceOfferStatus, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type {
  CreateAssistanceOfferInput,
  ListAssistanceOffersQuery,
  UpdateAssistanceOfferStatusInput
} from '../validators/assistance.validator.js';
import { ConflictError, NotFoundError, ForbiddenError, ValidationError } from '../utils/errors.js';
import type { AuthUser } from '../types/auth.types.js';
import { randomUUID } from 'node:crypto';
import { activeAssignments, incidentScope, jurisdictionScope, lockStaffGrant, staffRole } from './jurisdiction.service.js';
import { communicationEnabled, queueNotice } from './communication.service.js';
import { closedIncidentStates } from './nearbyEmergency.service.js';


const ALLOWED_ASSISTANCE_TRANSITIONS: Record<AssistanceOfferStatus, AssistanceOfferStatus[]> = {
  [AssistanceOfferStatus.OFFERED]: [
    AssistanceOfferStatus.ACCEPTED,
    AssistanceOfferStatus.DECLINED,
    AssistanceOfferStatus.CANCELLED
  ],
  [AssistanceOfferStatus.ACCEPTED]: [
    AssistanceOfferStatus.IN_PROGRESS,
    AssistanceOfferStatus.CANCELLED
  ],
  [AssistanceOfferStatus.IN_PROGRESS]: [
    AssistanceOfferStatus.COMPLETED,
    AssistanceOfferStatus.CANCELLED
  ],
  [AssistanceOfferStatus.DECLINED]: [],
  [AssistanceOfferStatus.CANCELLED]: [],
  [AssistanceOfferStatus.COMPLETED]: [],
  [AssistanceOfferStatus.EXPIRED]: []
};

const publicOffer = {
  id: true, incidentId: true, assistanceType: true, message: true,
  status: true, expiresAt: true, createdAt: true, updatedAt: true,
  offeredByUser: { select: { id: true, displayName: true, role: true } }
} satisfies Prisma.AssistanceOfferSelect;

export class AssistanceService {
  constructor(private readonly prisma: PrismaClient = getPrismaClient()) {}

  private async visibleTo(db: PrismaClient | Prisma.TransactionClient, user: AuthUser): Promise<Prisma.AssistanceOfferWhereInput> {
    const incident = await incidentScope(db, user);
    return user.role === 'CITIZEN'
      ? { OR: [{ offeredByUserId: user.id }, { incident }] }
      : { incident };
  }

  async createOffer(requestedIncident: string | undefined, input: CreateAssistanceOfferInput, user: AuthUser) {
    if (user.role !== 'CITIZEN') throw new ForbiddenError('Only citizens can offer assistance.');
    if (input.assistanceType !== 'FOOD_WATER') {
      throw new ValidationError('This workflow accepts offers of food, water and supplies only.');
    }
    const id = input.id ?? randomUUID();
    const message = input.message?.trim() || null;
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    return this.prisma.$transaction(async tx => {
      const notification = input.nearbyNotificationId
        ? await tx.nearbyNotification.findFirst({
            where: { id: input.nearbyNotificationId, recipientId: user.id, incidentId: { not: null } },
            select: { id: true, incidentId: true }
          })
        : null;
      const incidentId = notification?.incidentId ?? requestedIncident;
      if (!incidentId) throw new NotFoundError('No eligible incident is available for this offer.');
      const receipt = (duplicate: boolean) => ({ committed: true, duplicate,
        ...(notification && { nearbyNotificationId: notification.id }),
      });
      const replay = async () => {
        const prior = await tx.assistanceOffer.findUnique({ where: { id }, select: {
          ...publicOffer, offeredByUserId: true
        } });
        if (!prior) return null;
        const { offeredByUserId, ...offer } = prior;
        if (offeredByUserId !== user.id || offer.incidentId !== incidentId ||
            offer.assistanceType !== input.assistanceType || offer.message !== message ||
            (offer.expiresAt?.getTime() ?? null) !== (expiresAt?.getTime() ?? null)) {
          throw new ConflictError('The offer identity is already in use.');
        }
        return { ...offer, ...receipt(true) };
      };
      const prior = await replay();
      if (prior) return prior;
      const now = new Date();
      if (expiresAt && expiresAt <= now) throw new ValidationError('Offer expiry must be in the future.');
      await tx.$queryRaw`SELECT id FROM incident_reports WHERE id = ${incidentId} FOR SHARE`;
      const incident = await tx.incidentReport.findFirst({
        where: {
          id: incidentId, status: { notIn: [...closedIncidentStates] },
          OR: [
            { reporterId: user.id },
            { nearbyEvent: { expiresAt: { gt: now }, recipients: { some: { recipientId: user.id, response: 'OFFERED', ...(notification && { id: notification.id }) } } } },
          ]
        },
        select: { id: true }
      });
      if (!incident) throw new NotFoundError('No eligible incident is available for this offer.');
      const created = await tx.assistanceOffer.createMany({ skipDuplicates: true, data: {
        id, incidentId, offeredByUserId: user.id, assistanceType: input.assistanceType, message, expiresAt
      } });
      if (!created.count) {
        const concurrent = await replay();
        if (concurrent) return concurrent;
        throw new ConflictError('The offer could not be recorded.');
      }
      await tx.assistanceOfferEvent.create({ data: {
        offerId: id, actorId: user.id, actorRole: user.role, status: 'OFFERED'
      } });
      const offer = await tx.assistanceOffer.findUniqueOrThrow({ where: { id }, select: publicOffer });
      return { ...offer, ...receipt(false) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async getOfferById(id: string, user: AuthUser) {
    return this.prisma.$transaction(async tx => {
      const offer = await tx.assistanceOffer.findFirst({
        where: { id, ...await this.visibleTo(tx, user) },
        select: { ...publicOffer, incident: { select: { jurisdictionKey: true } } }
      });
      if (!offer) throw new NotFoundError();
      const { incident, ...published } = offer;
      if (staffRole(user)) await lockStaffGrant(tx, user, incident.jurisdictionKey, 'READ');
      const history = await tx.assistanceOfferEvent.findMany({
        where: { offerId: id }, orderBy: { sequence: 'asc' },
        select: { status: true, createdAt: true, ...(staffRole(user) && { actorId: true, actorRole: true }) },
      });
      if (user.role === 'CITIZEN' && published.offeredByUser.id !== user.id) {
        const { offeredByUser: _, ...recipientView } = published;
        return { ...recipientView, history };
      }
      return { ...published, history };
    });
  }

  async listOffers(query: ListAssistanceOffersQuery, user: AuthUser) {
    const where: Prisma.AssistanceOfferWhereInput = {
      ...await this.visibleTo(this.prisma, user),
      ...(query.incidentId && { incidentId: query.incidentId }),
      ...(query.status && { status: query.status }),
      ...(query.mine && { offeredByUserId: user.id }),
    };
    if (query.cursor && !await this.prisma.assistanceOffer.count({ where: { ...where, id: query.cursor } })) {
      throw new NotFoundError();
    }
    const reviewScope = staffRole(user) ? await jurisdictionScope(this.prisma, user, 'REVIEW') : null;
    const results = await this.prisma.assistanceOffer.findMany({
      where, take: query.limit + 1,
      ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { ...publicOffer, offeredByUserId: true, incident: { select: { reporterId: true, status: true, jurisdictionKey: true } } }
    });
    const items = results.slice(0, query.limit).map(({ offeredByUserId, incident, offeredByUser, ...offer }) => ({
      ...offer,
      ...(user.role !== 'CITIZEN' || offeredByUserId === user.id ? { offeredByUser } : {}),
      canReview: (user.role === 'CITIZEN' && incident.reporterId === user.id && offeredByUserId !== user.id ||
        reviewScope !== null && (reviewScope.jurisdictionKey === undefined ||
          incident.jurisdictionKey !== null && reviewScope.jurisdictionKey.in.includes(incident.jurisdictionKey)))
        && offer.status === 'OFFERED' && (!offer.expiresAt || offer.expiresAt > new Date())
        && !closedIncidentStates.some(status => status === incident.status),
    }));
    return { items, nextCursor: results.length > query.limit ? items.at(-1)?.id ?? null : null };
  }

  async updateOfferStatus(id: string, input: UpdateAssistanceOfferStatusInput, user: AuthUser) {
    return this.prisma.$transaction(async tx => {
      const parent = await tx.assistanceOffer.findUnique({ where: { id }, select: { incidentId: true } });
      if (!parent) throw new NotFoundError();
      await tx.$queryRaw`SELECT id FROM incident_reports WHERE id = ${parent.incidentId} FOR SHARE`;
      await tx.$queryRaw`SELECT id FROM assistance_offers WHERE id = ${id} FOR UPDATE`;
      const offer = await tx.assistanceOffer.findUnique({
        where: { id }, include: { incident: { select: { reporterId: true, jurisdictionKey: true, status: true } } }
      });
      if (!offer) throw new NotFoundError();
      const coordinator = staffRole(user);
      const citizen = user.role === 'CITIZEN';
      const volunteer = citizen && offer.offeredByUserId === user.id;
      const recipient = citizen && offer.incident.reporterId === user.id && !volunteer;
      const next = input.status;
      const permitted = next === 'CANCELLED' ? volunteer || coordinator
        : next === 'IN_PROGRESS' || next === 'COMPLETED' ? volunteer
        : next === 'ACCEPTED' || next === 'DECLINED' ? recipient || coordinator
        : false;
      if (coordinator) await lockStaffGrant(tx, user, offer.incident.jurisdictionKey, 'REVIEW');
      if (!permitted) throw new ForbiddenError('This role cannot perform the requested assistance action.');
      if (offer.status === next) return { id, status: next, updatedAt: offer.updatedAt };
      if (!ALLOWED_ASSISTANCE_TRANSITIONS[offer.status].includes(next)) {
        throw new ValidationError(`Invalid assistance transition from ${offer.status} to ${next}.`);
      }
      if (next !== 'CANCELLED' && ((offer.expiresAt && offer.expiresAt <= new Date()) ||
          closedIncidentStates.some(status => status === offer.incident.status))) {
        throw new ConflictError('The offer or incident is no longer open.');
      }
      const updated = await tx.assistanceOffer.update({ where: { id }, data: { status: next } });
      const event = await tx.assistanceOfferEvent.create({ data: {
        offerId: id, actorId: user.id, actorRole: user.role, status: next
      } });
      if (communicationEnabled() && (next === 'ACCEPTED' || next === 'IN_PROGRESS')) {
        const kind = next === 'ACCEPTED' ? 'ASSISTANCE_ACCEPTED' : 'ASSISTANCE_STARTED';
        await queueNotice(tx, event.id, kind, { admin: true }, 2, undefined, offer.incidentId);
        const assignments = await tx.rescueAssignment.findMany({
          where: { incidentId: offer.incidentId, status: { in: [...activeAssignments] } },
          select: { id: true }
        });
        for (const assignment of assignments) {
          await queueNotice(tx, event.id, kind, { assignment: assignment.id }, 2, undefined, offer.incidentId);
        }
      }
      return { id, status: updated.status, updatedAt: updated.updatedAt };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }
}

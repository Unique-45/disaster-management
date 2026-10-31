import { Prisma, AssistanceOfferStatus, UserRole, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type {
  CreateAssistanceOfferInput,
  ListAssistanceOffersQuery,
  UpdateAssistanceOfferStatusInput
} from '../validators/assistance.validator.js';
import { NotFoundError, ForbiddenError, ValidationError } from '../utils/errors.js';
import type { AuthUser } from '../types/auth.types.js';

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

export class AssistanceService {
  private prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? getPrismaClient();
  }

  async createOffer(
    incidentId: string,
    input: CreateAssistanceOfferInput,
    user: AuthUser
  ) {
    // 1. Verify target incident exists
    const incident = await this.prisma.incidentReport.findUnique({
      where: { id: incidentId }
    });

    if (!incident) {
      throw new NotFoundError(`Incident '${incidentId}' not found`);
    }

    // 2. Create assistance offer
    const offer = await this.prisma.assistanceOffer.create({
      data: {
        id: input.id,
        incidentId,
        offeredByUserId: user.id,
        assistanceType: input.assistanceType,
        message: input.message ?? null,
        status: AssistanceOfferStatus.OFFERED,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null
      },
      include: {
        offeredByUser: {
          select: {
            id: true,
            displayName: true,
            role: true
          }
        }
      }
    });

    return {
      id: offer.id,
      incidentId: offer.incidentId,
      assistanceType: offer.assistanceType,
      message: offer.message,
      status: offer.status,
      offeredByUser: offer.offeredByUser,
      expiresAt: offer.expiresAt ? offer.expiresAt.toISOString() : null,
      createdAt: offer.createdAt.toISOString()
    };
  }

  async getOfferById(id: string) {
    const offer = await this.prisma.assistanceOffer.findUnique({
      where: { id },
      include: {
        offeredByUser: {
          select: {
            id: true,
            displayName: true,
            role: true
          }
        }
      }
    });

    if (!offer) {
      throw new NotFoundError(`Assistance offer '${id}' not found`);
    }

    return {
      id: offer.id,
      incidentId: offer.incidentId,
      assistanceType: offer.assistanceType,
      message: offer.message,
      status: offer.status,
      offeredByUser: offer.offeredByUser,
      expiresAt: offer.expiresAt ? offer.expiresAt.toISOString() : null,
      createdAt: offer.createdAt.toISOString()
    };
  }

  async listOffers(query: ListAssistanceOffersQuery) {
    const limit = query.limit;
    const whereClause: Prisma.AssistanceOfferWhereInput = {};

    if (query.incidentId) {
      whereClause.incidentId = query.incidentId;
    }
    if (query.status) {
      whereClause.status = query.status;
    }

    const records = await this.prisma.assistanceOffer.findMany({
      where: whereClause,
      take: limit + 1,
      cursor: query.cursor ? { id: query.cursor } : undefined,
      skip: query.cursor ? 1 : 0,
      orderBy: { createdAt: 'desc' },
      include: {
        offeredByUser: {
          select: {
            id: true,
            displayName: true,
            role: true
          }
        }
      }
    });

    let nextCursor: string | null = null;
    if (records.length > limit) {
      const nextItem = records.pop();
      nextCursor = nextItem ? nextItem.id : null;
    }

    const items = records.map((record) => ({
      id: record.id,
      incidentId: record.incidentId,
      assistanceType: record.assistanceType,
      message: record.message,
      status: record.status,
      offeredByUser: record.offeredByUser,
      expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
      createdAt: record.createdAt.toISOString()
    }));

    return { items, nextCursor };
  }

  async updateOfferStatus(
    id: string,
    input: UpdateAssistanceOfferStatusInput,
    user: AuthUser
  ) {
    const offer = await this.prisma.assistanceOffer.findUnique({
      where: { id },
      include: { incident: true }
    });

    if (!offer) {
      throw new NotFoundError(`Assistance offer '${id}' not found`);
    }

    const currentStatus = offer.status;
    const requestedStatus = input.status;

    // Validate state machine transition per docs/STATUS_LIFECYCLE.md
    const allowed = ALLOWED_ASSISTANCE_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(requestedStatus)) {
      throw new ValidationError(
        `Invalid assistance transition: Cannot transition offer from '${currentStatus}' to '${requestedStatus}'. Allowed: [${allowed.join(', ')}]`
      );
    }

    // Role / Identity checks:
    // - Offerer can CANCEL
    // - Incident reporter, Operator, or Admin can ACCEPT, DECLINE, or COMPLETE
    const isOfferer = offer.offeredByUserId === user.id;
    const isIncidentReporter = offer.incident?.reporterId === user.id;
    const isCoordinator = user.role === UserRole.ADMIN || user.role === UserRole.OPERATOR;

    if (requestedStatus === AssistanceOfferStatus.CANCELLED) {
      if (!isOfferer && !isCoordinator) {
        throw new ForbiddenError('Only the offering user or a coordinator can cancel this offer');
      }
    } else {
      if (!isIncidentReporter && !isCoordinator) {
        throw new ForbiddenError('Only the affected incident reporter or an authorized coordinator can accept, decline, or complete this offer');
      }
    }

    const updated = await this.prisma.assistanceOffer.update({
      where: { id },
      data: { status: requestedStatus }
    });

    return {
      id: updated.id,
      status: updated.status,
      updatedAt: updated.updatedAt.toISOString()
    };
  }
}

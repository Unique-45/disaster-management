import { exerciseJurisdiction } from './jurisdiction.service.js';
import { Prisma, RoadConditionStatus, VerificationStatus, UserRole, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type { CreateRoadClosureInput, ListRoadClosuresQuery, UpdateRoadClosureStatusInput } from '../validators/roadClosure.validator.js';
import { NotFoundError, ForbiddenError } from '../utils/errors.js';
import type { AuthUser } from '../types/auth.types.js';

export class RoadClosureService {
  private prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? getPrismaClient();
  }

  async createClosure(input: CreateRoadClosureInput, user?: AuthUser) {
    const isPrivileged = user?.role === UserRole.ADMIN || user?.role === UserRole.OPERATOR;
    const defaultVerification = isPrivileged && exerciseJurisdiction()
      ? (input.verificationStatus ?? VerificationStatus.VERIFIED)
      : VerificationStatus.UNVERIFIED;

    const record = await this.prisma.roadClosure.create({
      data: {
        id: input.id,
        reportedByUserId: user?.id ?? null,
        description: input.description,
        latitude: input.latitude,
        longitude: input.longitude,
        source: exerciseJurisdiction() ? input.source : 'USER_OBSERVATION',
        reportedAt: new Date(input.reportedAt),
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        verificationStatus: defaultVerification,
        status: RoadConditionStatus.ACTIVE
      }
    });

    return {
      id: record.id,
      description: record.description,
      latitude: record.latitude,
      longitude: record.longitude,
      source: record.source,
      status: record.status,
      verificationStatus: record.verificationStatus,
      reportedAt: record.reportedAt.toISOString(),
      expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
      receivedAt: record.receivedAt.toISOString()
    };
  }

  async getClosureById(id: string) {
    const record = await this.prisma.roadClosure.findUnique({
      where: { id }
    });

    if (!record) {
      throw new NotFoundError(`Road closure report '${id}' not found`);
    }

    return {
      id: record.id,
      description: record.description,
      latitude: record.latitude,
      longitude: record.longitude,
      source: record.source,
      status: record.status,
      verificationStatus: record.verificationStatus,
      reportedAt: record.reportedAt.toISOString(),
      expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
      receivedAt: record.receivedAt.toISOString()
    };
  }

  async listClosures(query: ListRoadClosuresQuery) {
    const limit = query.limit;
    const whereClause: Prisma.RoadClosureWhereInput = {
      status: query.status
    };

    if (query.verificationStatus) {
      whereClause.verificationStatus = query.verificationStatus;
    }

    const records = await this.prisma.roadClosure.findMany({
      where: whereClause,
      take: limit + 1,
      cursor: query.cursor ? { id: query.cursor } : undefined,
      skip: query.cursor ? 1 : 0,
      orderBy: { reportedAt: 'desc' }
    });

    let nextCursor: string | null = null;
    if (records.length > limit) {
      const nextItem = records.pop();
      nextCursor = nextItem ? nextItem.id : null;
    }

    const items = records.map((record) => ({
      id: record.id,
      description: record.description,
      latitude: record.latitude,
      longitude: record.longitude,
      source: record.source,
      status: record.status,
      verificationStatus: record.verificationStatus,
      reportedAt: record.reportedAt.toISOString(),
      expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
      receivedAt: record.receivedAt.toISOString()
    }));

    return { items, nextCursor };
  }

  async updateClosureStatus(id: string, input: UpdateRoadClosureStatusInput, user: AuthUser) {
    const record = await this.prisma.roadClosure.findUnique({
      where: { id }
    });

    if (!record) {
      throw new NotFoundError(`Road closure report '${id}' not found`);
    }

    const isPrivileged = user.role === UserRole.ADMIN || user.role === UserRole.OPERATOR;
    const isReporter = record.reportedByUserId === user.id;

    if ((!isPrivileged || !exerciseJurisdiction()) && (!isReporter || record.verificationStatus === VerificationStatus.VERIFIED)) {
      throw new ForbiddenError('You do not have permission to update this road closure');
    }

    const updated = await this.prisma.roadClosure.update({
      where: { id },
      data: {
        status: input.status,
        verificationStatus: isPrivileged && exerciseJurisdiction() && input.verificationStatus
          ? input.verificationStatus
          : record.verificationStatus
      }
    });

    return {
      id: updated.id,
      status: updated.status,
      verificationStatus: updated.verificationStatus,
      updatedAt: updated.updatedAt.toISOString()
    };
  }
}

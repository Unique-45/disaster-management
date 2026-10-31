import { Prisma, IncidentStatus, VerificationStatus, UserRole, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type { CreateReportInput, ListReportsQuery } from '../validators/incident.validator.js';
import type { UpdateIncidentStatusInput } from '../validators/lifecycle.validator.js';
import { ConflictError, NotFoundError, ForbiddenError, ValidationError } from '../utils/errors.js';
import type { AuthUser } from '../types/auth.types.js';

export interface ReportCreationResult {
  reportId: string;
  incident_id?: string;
  status: IncidentStatus;
  receivedAt: string;
  duplicate: boolean;
}

export interface SanitizedIncident {
  id: string;
  clientSubmissionId: string;
  incidentType: string;
  description: string;
  latitude: number;
  longitude: number;
  severity: string;
  status: IncidentStatus;
  verificationStatus: VerificationStatus;
  createdAt: string;
  receivedAt: string;
  locationCapturedAt?: string | null;
  locationSource?: string | null;
  photoReference?: string | null;
  reporter?: {
    id: string;
    displayName?: string | null;
    role: string;
  } | null;
}

export interface StatusHistoryItem {
  id: string;
  incidentId: string;
  previousStatus: IncidentStatus | null;
  newStatus: IncidentStatus;
  changedByUserId: string | null;
  changedByUser?: {
    id: string;
    displayName?: string | null;
    role: string;
  } | null;
  reason: string | null;
  requestId: string | null;
  createdAt: string;
}

// Canonical transition map per docs/STATUS_LIFECYCLE.md
const ALLOWED_INCIDENT_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  [IncidentStatus.RECEIVED]: [
    IncidentStatus.UNDER_REVIEW,
    IncidentStatus.REJECTED,
    IncidentStatus.DUPLICATE
  ],
  [IncidentStatus.UNDER_REVIEW]: [
    IncidentStatus.VERIFIED,
    IncidentStatus.REJECTED,
    IncidentStatus.DUPLICATE
  ],
  [IncidentStatus.VERIFIED]: [
    IncidentStatus.ASSIGNED,
    IncidentStatus.IN_PROGRESS,
    IncidentStatus.RESOLVED,
    IncidentStatus.UNDER_REVIEW
  ],
  [IncidentStatus.ASSIGNED]: [
    IncidentStatus.IN_PROGRESS,
    IncidentStatus.RESOLVED,
    IncidentStatus.UNDER_REVIEW
  ],
  [IncidentStatus.IN_PROGRESS]: [
    IncidentStatus.RESOLVED,
    IncidentStatus.ASSIGNED,
    IncidentStatus.UNDER_REVIEW
  ],
  [IncidentStatus.RESOLVED]: [
    IncidentStatus.UNDER_REVIEW // Reopen only permitted for ADMIN
  ],
  [IncidentStatus.REJECTED]: [],
  [IncidentStatus.DUPLICATE]: []
};

export class IncidentService {
  private prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? getPrismaClient();
  }

  async createReport(
    input: CreateReportInput,
    user?: AuthUser,
    requestId?: string
  ): Promise<ReportCreationResult> {
    const submissionId = input.clientSubmissionId || input.id!;

    // 1. Check for existing report with the same clientSubmissionId
    const existing = await this.prisma.incidentReport.findUnique({
      where: { clientSubmissionId: submissionId }
    });

    if (existing) {
      // Conflict detection: verify if content differs materially
      const isDifferentType = existing.incidentType !== input.incidentType;
      const isDifferentLat = Math.abs(existing.latitude - input.latitude) > 0.001;
      const isDifferentLng = Math.abs(existing.longitude - input.longitude) > 0.001;

      if (isDifferentType || isDifferentLat || isDifferentLng) {
        throw new ConflictError(
          `Submission ID conflict: Report ID '${submissionId}' was already submitted with different incident parameters.`
        );
      }

      // Safe idempotent retry: return existing record
      return {
        reportId: existing.id,
        incident_id: existing.id,
        status: existing.status,
        receivedAt: existing.receivedAt.toISOString(),
        duplicate: true
      };
    }

    // 2. Insert new incident and audit history in a transaction
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const incident = await tx.incidentReport.create({
          data: {
            id: input.id,
            clientSubmissionId: submissionId,
            reporterId: user?.id ?? null,
            incidentType: input.incidentType,
            description: input.description,
            latitude: input.latitude,
            longitude: input.longitude,
            severity: input.severity,
            createdAt: new Date(input.createdAt),
            locationCapturedAt: input.locationCapturedAt ? new Date(input.locationCapturedAt) : null,
            locationSource: input.locationSource ?? null,
            photoReference: input.photoReference ?? null,
            status: IncidentStatus.RECEIVED,
            verificationStatus: VerificationStatus.UNVERIFIED
          }
        });

        await tx.incidentStatusHistory.create({
          data: {
            incidentId: incident.id,
            previousStatus: null,
            newStatus: IncidentStatus.RECEIVED,
            changedByUserId: user?.id ?? null,
            reason: 'Initial emergency report submission',
            requestId: requestId ?? null
          }
        });

        return incident;
      });

      return {
        reportId: result.id,
        incident_id: result.id,
        status: result.status,
        receivedAt: result.receivedAt.toISOString(),
        duplicate: false
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const concurrent = await this.prisma.incidentReport.findUnique({
          where: { clientSubmissionId: submissionId }
        });
        if (concurrent) {
          return {
            reportId: concurrent.id,
            incident_id: concurrent.id,
            status: concurrent.status,
            receivedAt: concurrent.receivedAt.toISOString(),
            duplicate: true
          };
        }
      }
      throw error;
    }
  }

  async updateIncidentStatus(
    id: string,
    input: UpdateIncidentStatusInput,
    user: AuthUser,
    requestId?: string
  ): Promise<{ id: string; status: IncidentStatus; previousStatus: IncidentStatus; updatedAt: string }> {
    // 1. Role permission validation: Citizens are strictly prohibited from altering status
    if (user.role === UserRole.CITIZEN) {
      throw new ForbiddenError('Citizens are not permitted to change incident operational status');
    }

    // 2. Find target incident
    const incident = await this.prisma.incidentReport.findFirst({
      where: {
        OR: [{ id }, { clientSubmissionId: id }]
      }
    });

    if (!incident) {
      throw new NotFoundError(`Incident report '${id}' not found`);
    }

    const currentStatus = incident.status;
    const requestedStatus = input.status;

    // If identical status requested with no verification change, idempotent return
    if (currentStatus === requestedStatus && !input.verificationStatus) {
      return {
        id: incident.id,
        status: incident.status,
        previousStatus: currentStatus,
        updatedAt: incident.updatedAt.toISOString()
      };
    }

    // 3. Validate state machine transition per docs/STATUS_LIFECYCLE.md
    const allowedTargets = ALLOWED_INCIDENT_TRANSITIONS[currentStatus] || [];
    if (!allowedTargets.includes(requestedStatus)) {
      throw new ValidationError(
        `Invalid status transition: Cannot transition incident from '${currentStatus}' to '${requestedStatus}'. Allowed transitions: [${allowedTargets.join(', ')}]`
      );
    }

    // Reopen restriction: Only ADMIN can reopen a RESOLVED incident
    if (currentStatus === IncidentStatus.RESOLVED && user.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Only an Administrator can reopen a RESOLVED incident');
    }

    // Responder restriction: Responders may only update progress on active incidents
    if (user.role === UserRole.RESPONDER) {
      const allowedResponderTransitions: IncidentStatus[] = [
        IncidentStatus.IN_PROGRESS,
        IncidentStatus.RESOLVED
      ];
      if (!allowedResponderTransitions.includes(requestedStatus)) {
        throw new ForbiddenError(`Responders are only permitted to transition incidents to IN_PROGRESS or RESOLVED`);
      }
    }

    // 4. Atomic status update and audit history recording
    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedIncident = await tx.incidentReport.update({
        where: { id: incident.id },
        data: {
          status: requestedStatus,
          verificationStatus: input.verificationStatus ?? (
            requestedStatus === IncidentStatus.VERIFIED ? VerificationStatus.VERIFIED :
            requestedStatus === IncidentStatus.REJECTED ? VerificationStatus.REJECTED :
            incident.verificationStatus
          )
        }
      });

      await tx.incidentStatusHistory.create({
        data: {
          incidentId: incident.id,
          previousStatus: currentStatus,
          newStatus: requestedStatus,
          changedByUserId: user.id,
          reason: input.reason ?? `Status updated from ${currentStatus} to ${requestedStatus}`,
          requestId: requestId ?? null
        }
      });

      return updatedIncident;
    });

    return {
      id: updated.id,
      status: updated.status,
      previousStatus: currentStatus,
      updatedAt: updated.updatedAt.toISOString()
    };
  }

  async getIncidentHistory(id: string): Promise<StatusHistoryItem[]> {
    const incident = await this.prisma.incidentReport.findFirst({
      where: {
        OR: [{ id }, { clientSubmissionId: id }]
      }
    });

    if (!incident) {
      throw new NotFoundError(`Incident report '${id}' not found`);
    }

    const history = await this.prisma.incidentStatusHistory.findMany({
      where: { incidentId: incident.id },
      orderBy: { createdAt: 'asc' },
      include: {
        changedByUser: {
          select: {
            id: true,
            displayName: true,
            role: true
          }
        }
      }
    });

    return history.map((item) => ({
      id: item.id,
      incidentId: item.incidentId,
      previousStatus: item.previousStatus,
      newStatus: item.newStatus,
      changedByUserId: item.changedByUserId,
      changedByUser: item.changedByUser,
      reason: item.reason,
      requestId: item.requestId,
      createdAt: item.createdAt.toISOString()
    }));
  }

  async getReportById(id: string, caller?: AuthUser): Promise<SanitizedIncident> {
    const report = await this.prisma.incidentReport.findFirst({
      where: {
        OR: [{ id }, { clientSubmissionId: id }]
      },
      include: {
        reporter: {
          select: {
            id: true,
            displayName: true,
            role: true
          }
        }
      }
    });

    if (!report) {
      throw new NotFoundError(`Incident report '${id}' not found`);
    }

    return this.sanitizeReport(report, caller);
  }

  async listReports(
    query: ListReportsQuery,
    caller?: AuthUser
  ): Promise<{ items: SanitizedIncident[]; nextCursor: string | null }> {
    const limit = query.limit;
    const whereClause: Prisma.IncidentReportWhereInput = {};

    if (query.status) {
      whereClause.status = query.status;
    }
    if (query.incidentType) {
      whereClause.incidentType = query.incidentType;
    }
    if (query.since) {
      whereClause.updatedAt = { gte: new Date(query.since) };
    }

    const records = await this.prisma.incidentReport.findMany({
      where: whereClause,
      take: limit + 1,
      cursor: query.cursor ? { id: query.cursor } : undefined,
      skip: query.cursor ? 1 : 0,
      orderBy: { createdAt: 'desc' },
      include: {
        reporter: {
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

    const items = records.map((record) => this.sanitizeReport(record, caller));
    return { items, nextCursor };
  }

  private sanitizeReport(
    report: any,
    caller?: AuthUser
  ): SanitizedIncident {
    const isPrivileged = caller?.role === UserRole.ADMIN || caller?.role === UserRole.OPERATOR;

    return {
      id: report.id,
      clientSubmissionId: report.clientSubmissionId,
      incidentType: report.incidentType,
      description: report.description,
      latitude: report.latitude,
      longitude: report.longitude,
      severity: report.severity,
      status: report.status,
      verificationStatus: report.verificationStatus,
      createdAt: report.createdAt instanceof Date ? report.createdAt.toISOString() : report.createdAt,
      receivedAt: report.receivedAt instanceof Date ? report.receivedAt.toISOString() : report.receivedAt,
      locationCapturedAt: report.locationCapturedAt ? new Date(report.locationCapturedAt).toISOString() : null,
      locationSource: report.locationSource,
      photoReference: report.photoReference,
      reporter: isPrivileged || (caller && caller.id === report.reporterId) ? report.reporter : null
    };
  }
}

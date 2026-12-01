import { Prisma, IncidentStatus, VerificationStatus, UserRole, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type { CreateReportInput, ListReportsQuery } from '../validators/incident.validator.js';
import type { UpdateIncidentStatusInput } from '../validators/lifecycle.validator.js';
import { AppError, ConflictError, NotFoundError, ForbiddenError, ValidationError } from '../utils/errors.js';
import { enqueueEmergencyTriage } from './emergencyTriage.service.js';
import { enqueueNearbyEmergency } from './nearbyEmergency.service.js';
import type { AuthUser } from '../types/auth.types.js';

export interface ReportCreationResult {
  reportId: string;
  incident_id?: string;
  clientSubmissionId: string;
  committed: true;
  status: IncidentStatus;
  receivedAt: string;
  duplicate: boolean;
}

export interface SanitizedIncident {
  id: string;
  clientSubmissionId: string;
  incidentType: string;
  reportKind: 'STANDARD' | 'QUICK_SOS';
  description: string;
  latitude: number | null;
  longitude: number | null;
  locationAccuracyMeters?: number | null;
  severity: string;
  status: IncidentStatus;
  verificationStatus: VerificationStatus;
  createdAt: string;
  receivedAt: string;
  updatedAt: string;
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
  [IncidentStatus.RECEIVED]: [IncidentStatus.UNDER_REVIEW],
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

    const replay = (existing: Awaited<ReturnType<typeof this.prisma.incidentReport.findUniqueOrThrow>>): ReportCreationResult => {
      if (existing.reporterId !== (user?.id ?? null) ||
          (existing.reportKind ?? 'STANDARD') !== (input.reportKind ?? 'STANDARD') ||
          existing.incidentType !== input.incidentType || existing.description !== input.description ||
          existing.latitude !== input.latitude || existing.longitude !== input.longitude ||
          existing.severity !== input.severity || existing.locationSource !== (input.locationSource ?? null) ||
          existing.locationAccuracyMeters !== (input.locationAccuracyMeters ?? null) ||
          existing.locationCapturedAt?.getTime() !== (input.locationCapturedAt ? Date.parse(input.locationCapturedAt) : undefined) ||
          existing.photoReference !== (input.photoReference ?? null) ||
          existing.createdAt.getTime() !== Date.parse(input.createdAt)) {
        throw new ConflictError('Submission ID conflict.');
      }
      return {
        reportId: existing.id, incident_id: existing.id, clientSubmissionId: submissionId, committed: true,
        status: existing.status, receivedAt: existing.receivedAt.toISOString(), duplicate: true
      };
    };

    // 2. Insert new incident and audit history in a transaction
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        if (user) await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
        const existing = await tx.incidentReport.findUnique({ where: { clientSubmissionId: submissionId } });
        if (existing) return replay(existing);
        if (user && await tx.incidentReport.count({
          where: { reporterId: user.id, receivedAt: { gt: new Date(Date.now() - 600_000) } }
        }) >= 10) {
          throw new AppError(429, 'RATE_LIMITED', 'Report limit reached. Keep the original draft and retry later.');
        }
        const incident = await tx.incidentReport.create({
          data: {
            id: input.id,
            clientSubmissionId: submissionId,
            reporterId: user?.id ?? null,
            incidentType: input.incidentType,
            ...(input.reportKind ? { reportKind: input.reportKind } : {}),
            description: input.description,
            latitude: input.latitude,
            longitude: input.longitude,
            severity: input.severity,
            createdAt: new Date(input.createdAt),
            locationAccuracyMeters: input.locationAccuracyMeters,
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

        await enqueueNearbyEmergency(tx, incident);
        await enqueueEmergencyTriage(tx, incident);

        return {
          reportId: incident.id, incident_id: incident.id, clientSubmissionId: submissionId, committed: true as const,
          status: incident.status, receivedAt: incident.receivedAt.toISOString(), duplicate: false
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
      return result;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const concurrent = await this.prisma.incidentReport.findUnique({ where: { clientSubmissionId: submissionId } });
        if (concurrent) return replay(concurrent);
        throw new ConflictError('This report ID is already in use.');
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
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.OPERATOR) {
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
    if (requestedStatus === IncidentStatus.RESOLVED && user.role !== UserRole.OPERATOR) {
      throw new ForbiddenError('Final resolution requires the Operator role.');
    }
    if (requestedStatus === IncidentStatus.VERIFIED &&
        (incident.latitude === null || incident.longitude === null || !incident.locationSource ||
         incident.locationSource === 'LAST_KNOWN')) {
      throw new ValidationError('Establish the incident location before geographic verification.');
    }
    if (requestedStatus === IncidentStatus.ASSIGNED || requestedStatus === IncidentStatus.IN_PROGRESS) {
      throw new ValidationError('Use the assignment workflow to record team assignment and progress.');
    }
    if (input.verificationStatus && input.verificationStatus !==
        (requestedStatus === IncidentStatus.VERIFIED ? VerificationStatus.VERIFIED :
          requestedStatus === IncidentStatus.REJECTED ? VerificationStatus.REJECTED : incident.verificationStatus)) {
      throw new ValidationError('Verification must follow the incident lifecycle.');
    }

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

    if (requestedStatus === IncidentStatus.RESOLVED &&
        !await this.prisma.rescueAssignment.findFirst({
          where: { incidentId: incident.id, status: 'COMPLETED' }, select: { id: true }
        })) {
      throw new ConflictError('A completed field update is required before final resolution.');
    }
    // Reopen restriction: Only ADMIN can reopen a RESOLVED incident
    if (currentStatus === IncidentStatus.RESOLVED && user.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Only an Administrator can reopen a RESOLVED incident');
    }

    // 4. Atomic status update and audit history recording
    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedIncident = await tx.incidentReport.update({
        where: { id: incident.id, status: currentStatus },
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

  async getIncidentHistory(id: string, caller?: AuthUser): Promise<StatusHistoryItem[]> {
    const incident = await this.prisma.incidentReport.findFirst({
      where: {
        ...this.visibleTo(caller),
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
      changedByUserId: caller?.role === UserRole.CITIZEN ? null : item.changedByUserId,
      changedByUser: caller?.role === UserRole.CITIZEN ? null : item.changedByUser,
      reason: caller?.role === UserRole.CITIZEN ? null : item.reason,
      requestId: caller?.role === UserRole.CITIZEN ? null : item.requestId,
      createdAt: item.createdAt.toISOString()
    }));
  }

  async getReportById(id: string, caller?: AuthUser): Promise<SanitizedIncident> {
    const report = await this.prisma.incidentReport.findFirst({
      where: {
        ...this.visibleTo(caller),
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
    const whereClause = this.visibleTo(caller);

    if (query.status) {
      whereClause.status = query.status;
    }
    if (query.incidentType) {
      whereClause.incidentType = query.incidentType;
    }
    if (query.severity) whereClause.severity = query.severity;
    if (query.since) {
      whereClause.updatedAt = { gte: new Date(query.since) };
    }

    const records = await this.prisma.incidentReport.findMany({
      where: whereClause,
      take: limit + 1,
      cursor: query.cursor ? { id: query.cursor } : undefined,
      skip: query.cursor ? 1 : 0,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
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
      records.pop();
      nextCursor = records.at(-1)?.id ?? null;
    }

    const items = records.map((record) => this.sanitizeReport(record, caller));
    return { items, nextCursor };
  }

  private visibleTo(caller?: AuthUser): Prisma.IncidentReportWhereInput {
    if (caller?.role === UserRole.ADMIN || caller?.role === UserRole.OPERATOR) return {};
    if (caller?.role === UserRole.CITIZEN) return { reporterId: caller.id };
    if (caller?.role === UserRole.RESPONDER && caller.rescueTeamId) {
      return { rescueAssignments: { some: {
        rescueTeamId: caller.rescueTeamId, status: { in: ['ASSIGNED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'] }
      } } };
    }
    return { id: { in: [] } };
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
      reportKind: report.reportKind ?? 'STANDARD',
      description: report.description,
      latitude: report.latitude,
      longitude: report.longitude,
      severity: report.severity,
      status: report.status,
      verificationStatus: report.verificationStatus,
      createdAt: report.createdAt instanceof Date ? report.createdAt.toISOString() : report.createdAt,
      receivedAt: report.receivedAt instanceof Date ? report.receivedAt.toISOString() : report.receivedAt,
      updatedAt: report.updatedAt instanceof Date ? report.updatedAt.toISOString() : report.updatedAt,
      locationAccuracyMeters: report.locationAccuracyMeters,
      locationCapturedAt: report.locationCapturedAt ? new Date(report.locationCapturedAt).toISOString() : null,
      locationSource: report.locationSource,
      photoReference: report.photoReference,
      reporter: isPrivileged || (caller && caller.id === report.reporterId) ? report.reporter : null
    };
  }
}

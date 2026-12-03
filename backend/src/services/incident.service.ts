import { exerciseJurisdiction, incidentScope, lockStaffGrant, staffRole } from './jurisdiction.service.js';
import { queueNotice, communicationEnabled } from '../services/communication.service.js';
import { Prisma, IncidentStatus, VerificationStatus, UserRole, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type { CreateReportInput, ListReportsQuery } from '../validators/incident.validator.js';
import type { UpdateIncidentStatusInput } from '../validators/lifecycle.validator.js';
import { AppError, ConflictError, NotFoundError, ForbiddenError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';
import { evidenceHash, validateGroundPhotos } from './groundReportEvidence.js';
import { openEvidence, sealEvidence } from './exerciseEvidence.js';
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
  hasPhoto?: boolean;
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
    IncidentStatus.UNDER_REVIEW
  ],
  [IncidentStatus.ASSIGNED]: [IncidentStatus.IN_PROGRESS],
  [IncidentStatus.IN_PROGRESS]: [
    IncidentStatus.RESOLVED
  ],
  [IncidentStatus.RESOLVED]: [
    IncidentStatus.UNDER_REVIEW // Reopen only permitted for ADMIN
  ],
  [IncidentStatus.REJECTED]: [],
  [IncidentStatus.DUPLICATE]: []
};

const lastResolution = {
  where: { newStatus: IncidentStatus.RESOLVED },
  orderBy: { createdAt: 'desc' },
  take: 1,
  select: { createdAt: true }
} as const;

function locationRetentionExpired(status: IncidentStatus, resolvedAt?: Date) {
  if (status !== IncidentStatus.RESOLVED) return false;
  const days = Number(process.env.INCIDENT_LOCATION_RETENTION_DAYS ?? 90);
  const retention = Number.isSafeInteger(days) && days > 0 ? days : 90;
  return !resolvedAt || resolvedAt.getTime() <= Date.now() - retention * 86_400_000;
}

export class IncidentService {
  private prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? getPrismaClient();
  }

  async attachPhoto(incidentId: string, encoded: string, user: AuthUser) {
    const owner = { id: incidentId, reporterId: user.id, reportKind: 'STANDARD' } as const;
    if (!await this.prisma.incidentReport.findFirst({ where: owner, select: { id: true } })) {
      throw new NotFoundError();
    }
    const [photo] = await validateGroundPhotos([encoded]);
    return this.prisma.$transaction(async tx => {
      const [incident] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM incident_reports
        WHERE id = ${incidentId} AND reporterId = ${user.id} AND reportKind = 'STANDARD'
        FOR UPDATE
      `;
      if (!incident) throw new NotFoundError();
      const previous = await tx.incidentPhoto.findUnique({ where: { incidentId } });
      if (previous && previous.sourceSha256 !== photo.sourceSha256) {
        throw new ConflictError('This report already has a different committed photograph.');
      }
      const saved = previous ?? await tx.incidentPhoto.create({
        data: {
          incidentId,
          sourceSha256: photo.sourceSha256,
          derivativeSha256: photo.derivativeSha256,
          sealedJpeg: sealEvidence(photo.jpegBase64, `incident-photo/${incidentId}/${photo.derivativeSha256}`, 'incident')
        }
      });
      return { incidentId, sourceSha256: saved.sourceSha256, receivedAt: saved.receivedAt.toISOString(), committed: true, duplicate: !!previous };
    });
  }

  async readPhoto(incidentId: string, user: AuthUser) {
    const photo = await this.prisma.$transaction(async tx => {
      const incident = await tx.incidentReport.findFirst({
        where: { ...await incidentScope(tx, user), id: incidentId },
        select: { jurisdictionKey: true, attachment: true }
      });
      if (!incident?.attachment) throw new NotFoundError();
      if (staffRole(user)) {
        await lockStaffGrant(tx, user, incident.jurisdictionKey, 'READ');
        await lockStaffGrant(tx, user, incident.jurisdictionKey, 'LOCATION');
      }
      return incident.attachment;
    });
    const jpegBase64 = openEvidence(photo.sealedJpeg, `incident-photo/${incidentId}/${photo.derivativeSha256}`, 'incident');
    if (evidenceHash(Buffer.from(jpegBase64, 'base64')) !== photo.derivativeSha256) {
      throw new ServiceUnavailableError('Photograph integrity could not be verified.');
    }
    return { incidentId, jpegBase64 };
  }

  async createReport(
    input: CreateReportInput,
    user?: AuthUser,
    requestId?: string,
    options: { requireActiveOrigin?: boolean } = {}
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
        if (options.requireActiveOrigin) {
          const origin = user && await tx.user.findFirst({
            where: { id: user.id, role: 'CITIZEN', isActive: true, accountLifecycleState: null,
              credential: { emailVerifiedAt: { not: null } } },
            select: { id: true }
          });
          if (!origin) throw new ForbiddenError('Origin enrollment is not currently eligible.');
        }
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
        if (incident.reportKind === 'QUICK_SOS' || ['HIGH','CRITICAL'].includes(incident.severity)) {
          await queueNotice(tx, incident.id, 'SOS_RECEIVED', { admin:true }, 3, undefined, incident.id);
        }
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

  async addFollowup(incidentId: string, submissionId: string, message: string, user: AuthUser) {
    if (user.role !== 'CITIZEN') throw new ForbiddenError();
    return this.prisma.$transaction(async tx => {
      const [incident] = await tx.$queryRaw<{ status: IncidentStatus }[]>`
        SELECT status FROM incident_reports WHERE id = ${incidentId} AND reporterId = ${user.id}
          AND reportKind = 'QUICK_SOS' FOR UPDATE`;
      if (!incident) throw new NotFoundError();
      const existing = await tx.incidentFollowup.findUnique({
        where: { incidentId_submissionId: { incidentId, submissionId } }
      });
      if (existing) {
        if (existing.authorId !== user.id || existing.message !== message) {
          throw new ConflictError('This update ID is already associated with different text.');
        }
        return { incidentId, submissionId, receivedAt: existing.receivedAt, committed: true, duplicate: true };
      }
      if (['REJECTED', 'RESOLVED', 'DUPLICATE'].includes(incident.status)) {
        throw new ConflictError('This SOS is closed to new updates.');
      }
      const row = await tx.incidentFollowup.create({ data: { incidentId, submissionId, authorId: user.id, message } });
      await queueNotice(tx, incidentId + '/' + submissionId, 'SOS_REPORTER_UPDATE', { admin: true }, 2, undefined, incidentId);
      return { incidentId, submissionId, receivedAt: row.receivedAt, committed: true, duplicate: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async listFollowups(incidentId: string, user: AuthUser) {
    const isCitizen = user.role === 'CITIZEN';
    if (!isCitizen && !staffRole(user)) {
      throw new ForbiddenError();
    }
    const incident = await this.prisma.incidentReport.findFirst({
      where: { id: incidentId, reportKind: 'QUICK_SOS', ...await incidentScope(this.prisma, user) },
      select: { followups: {
        orderBy: [{ receivedAt: 'desc' }, { submissionId: 'desc' }], take: 30,
        select: { submissionId: true, message: true, receivedAt: true }
      } }
    });
    if (!incident) throw new NotFoundError();
    return incident.followups;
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
        ...await incidentScope(this.prisma, user, 'REVIEW'),
        OR: [{ id }, { clientSubmissionId: id }]
      }
    });

    if (!incident) {
      throw new NotFoundError(`Incident report '${id}' not found`);
    }

    const currentStatus = incident.status;
    const requestedStatus = input.status;
    if ((requestedStatus === IncidentStatus.RESOLVED || input.recommendation) && user.role !== UserRole.OPERATOR) {
      throw new ForbiddenError('Final resolution requires the Operator role.');
    }
    if (requestedStatus === IncidentStatus.VERIFIED &&
        (incident.latitude === null || incident.longitude === null || !incident.locationSource ||
         incident.locationSource === 'LAST_KNOWN')) {
      throw new ValidationError('Establish the incident location before geographic verification.');
    }
    const returnToTeam = Boolean(input.recommendation && requestedStatus === IncidentStatus.IN_PROGRESS);
    if (input.recommendation && !returnToTeam && requestedStatus !== IncidentStatus.RESOLVED) {
      throw new ValidationError('Choose resolution or return the recommendation for more field evidence.');
    }
    if (requestedStatus === IncidentStatus.ASSIGNED || (requestedStatus === IncidentStatus.IN_PROGRESS && !returnToTeam)) {
      throw new ValidationError('Use the assignment workflow to record team assignment and progress.');
    }
    if (input.verificationStatus && input.verificationStatus !==
        (requestedStatus === IncidentStatus.VERIFIED ? VerificationStatus.VERIFIED :
          requestedStatus === IncidentStatus.REJECTED ? VerificationStatus.REJECTED : incident.verificationStatus)) {
      throw new ValidationError('Verification must follow the incident lifecycle.');
    }

    // If identical status requested with no verification change, idempotent return
    if (currentStatus === requestedStatus && !input.verificationStatus && !input.recommendation) {
      return {
        id: incident.id,
        status: incident.status,
        previousStatus: currentStatus,
        updatedAt: incident.updatedAt.toISOString()
      };
    }

    // 3. Validate state machine transition per docs/STATUS_LIFECYCLE.md
    const allowedTargets = ALLOWED_INCIDENT_TRANSITIONS[currentStatus] || [];
    if (!allowedTargets.includes(requestedStatus) && !(returnToTeam && currentStatus === IncidentStatus.IN_PROGRESS)) {
      throw new ValidationError(
        `Invalid status transition: Cannot transition incident from '${currentStatus}' to '${requestedStatus}'. Allowed transitions: [${allowedTargets.join(', ')}]`
      );
    }

    if (requestedStatus === IncidentStatus.RESOLVED || returnToTeam) {
      if (!input.recommendation) throw new ConflictError('Select the current field recommendation to review.');
      if (!input.reason?.trim()) throw new ValidationError('Record the reason for the review decision.');
    }
    // Reopen restriction: Only ADMIN can reopen a RESOLVED incident
    if (currentStatus === IncidentStatus.RESOLVED && user.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Only an Administrator can reopen a RESOLVED incident');
    }

    // 4. Atomic status update and audit history recording
    const updated = await this.prisma.$transaction(async (tx) => {
      // Assignment updates use this same incident lock. Check the reviewed evidence after acquiring it.
      if (!exerciseJurisdiction()) {
        const [target] = await tx.$queryRaw<{ jurisdictionKey: string | null }[]>`
          SELECT jurisdictionKey FROM incident_reports WHERE id = ${incident.id} FOR UPDATE
        `;
        await lockStaffGrant(tx, user, target?.jurisdictionKey ?? null, 'REVIEW');
      }
      let decisionReason = input.reason;
      if (input.recommendation) {
        await tx.$queryRaw`SELECT id FROM incident_reports WHERE id = ${incident.id} FOR UPDATE`;
        const [latest, previous] = await tx.rescueAssignment.findMany({
          where: { incidentId: incident.id }, orderBy: [{ assignedAt: 'desc' }, { id: 'desc' }], take: 2
        });
        if (!latest || latest.id !== input.recommendation.assignmentId || latest.status !== 'COMPLETED' ||
            latest.completedAt?.getTime() !== Date.parse(input.recommendation.completedAt) ||
            previous?.assignedAt.getTime() === latest.assignedAt.getTime()) {
          throw new ConflictError('The current assignment has no matching recommendation. Refresh before reviewing.');
        }
        // Older clients could complete without a new note and inherit dispatch notes. Require an
        // attributable field update with evidence before approval; legacy cases can return to the team.
        if (!returnToTeam && !(latest.notes?.trim() && await tx.incidentStatusHistory.findFirst({
          where: { incidentId: incident.id, createdAt: { gte: latest.assignedAt },
            changedByUser: { role: 'RESPONDER' }, reason: 'Team update: COMPLETED — ' + latest.notes }
        }))) {
          throw new ConflictError('Return this recommendation to the team for field evidence.');
        }
        if (returnToTeam) {
          await tx.rescueAssignment.update({ where: { id: latest.id }, data: {
            status: 'ON_SCENE', completedAt: null, notes: input.reason!.trim(),
            updatedAt: new Date(Math.max(Date.now(), latest.completedAt!.getTime() + 1))
          } });
        }
        decisionReason = `Recommendation ${returnToTeam ? 'returned' : 'accepted'} for assignment ${latest.id}: ${input.reason!.trim()}`;
      }
      const updatedIncident = await tx.incidentReport.update({
        where: { id: incident.id, status: currentStatus },
        data: {
          status: requestedStatus,
          verificationStatus: input.verificationStatus ?? (
            requestedStatus === IncidentStatus.VERIFIED ? VerificationStatus.VERIFIED :
            requestedStatus === IncidentStatus.REJECTED ? VerificationStatus.REJECTED :
            requestedStatus === IncidentStatus.UNDER_REVIEW ? VerificationStatus.UNVERIFIED : incident.verificationStatus
          )
        }
      }).catch(error => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          throw new ConflictError('This incident changed. Refresh its current status before retrying.');
        }
        throw error;
      });

      await tx.incidentStatusHistory.create({
        data: {
          incidentId: incident.id,
          previousStatus: currentStatus,
          newStatus: requestedStatus,
          changedByUserId: user.id,
          reason: decisionReason ?? `Status updated from ${currentStatus} to ${requestedStatus}`,
          requestId: requestId ?? null
        }
      });

      if (returnToTeam && input.recommendation) {
        await queueNotice(tx, input.recommendation.assignmentId + input.recommendation.completedAt, 'RECOMMENDATION_RETURNED',
          { assignment: input.recommendation.assignmentId }, 2);
      }
      if (incident.reporterId) await queueNotice(tx, incident.id + updatedIncident.updatedAt.toISOString(), 'INCIDENT_' + requestedStatus, { owner:incident.reporterId, destination: { kind: 'INCIDENT', id: incident.id } });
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
        ...await incidentScope(this.prisma, caller),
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
        ...await incidentScope(this.prisma, caller),
        OR: [{ id }, { clientSubmissionId: id }]
      },
      include: {
        statusHistory: lastResolution,
        attachment: { select: { incidentId: true } },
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

    const expired = locationRetentionExpired(report.status, report.statusHistory?.[0]?.createdAt);
    if (caller && staffRole(caller) && !exerciseJurisdiction()) {
      return this.prisma.$transaction(async tx => {
        const [target] = await tx.$queryRaw<{ jurisdictionKey: string | null }[]>`
          SELECT jurisdictionKey FROM incident_reports WHERE id = ${report.id} FOR SHARE
        `;
        await lockStaffGrant(tx, caller, target?.jurisdictionKey ?? null, 'READ');
        const location = await incidentScope(tx, caller, 'LOCATION');
        const permitted = await tx.incidentReport.count({ where: { ...location, id: report.id } });
        if (permitted && !expired && report.latitude !== null && report.longitude !== null) {
          await lockStaffGrant(tx, caller, target.jurisdictionKey, 'LOCATION');
          await tx.incidentLocationAccess.create({ data: { actorId: caller.id, incidentId: report.id } });
        }
        return this.sanitizeReport(report, caller, expired || !permitted);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    }
    return this.sanitizeReport(report, caller, expired);
  }

  async listReports(
    query: ListReportsQuery,
    caller?: AuthUser
  ): Promise<{ items: SanitizedIncident[]; nextCursor: string | null }> {
    const limit = query.limit;
    const whereClause = await incidentScope(this.prisma, caller);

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
        statusHistory: lastResolution,
        attachment: { select: { incidentId: true } },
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

    const items = records.map((record) => this.sanitizeReport(record, caller,
      (Boolean(staffRole(caller)) && !exerciseJurisdiction()) ||
      locationRetentionExpired(record.status, record.statusHistory?.[0]?.createdAt)));
    return { items, nextCursor };
  }

  private sanitizeReport(
    report: any,
    caller?: AuthUser,
    redactLocation = false
  ): SanitizedIncident {
    const isPrivileged = caller?.role === UserRole.ADMIN || caller?.role === UserRole.OPERATOR;

    return {
      id: report.id,
      clientSubmissionId: report.clientSubmissionId,
      incidentType: report.incidentType,
      reportKind: report.reportKind ?? 'STANDARD',
      description: report.description,
      latitude: redactLocation ? null : report.latitude,
      longitude: redactLocation ? null : report.longitude,
      severity: report.severity,
      status: report.status,
      verificationStatus: report.verificationStatus,
      createdAt: report.createdAt instanceof Date ? report.createdAt.toISOString() : report.createdAt,
      receivedAt: report.receivedAt instanceof Date ? report.receivedAt.toISOString() : report.receivedAt,
      updatedAt: report.updatedAt instanceof Date ? report.updatedAt.toISOString() : report.updatedAt,
      locationAccuracyMeters: redactLocation ? null : report.locationAccuracyMeters,
      locationCapturedAt: !redactLocation && report.locationCapturedAt ? new Date(report.locationCapturedAt).toISOString() : null,
      locationSource: redactLocation ? null : report.locationSource,
      photoReference: redactLocation ? null : report.photoReference,
      ...(report.attachment ? { hasPhoto: true } : {}),
      reporter: isPrivileged || (caller && caller.id === report.reporterId) ? report.reporter : null
    };
  }
}

import { exerciseJurisdiction, jurisdictionScope, lockStaffGrant, staffRole } from './jurisdiction.service.js';
import { queueNotice, communicationEnabled } from '../services/communication.service.js';
import { realtimeHub, type RescueTeamAvailability } from './realtime.service.js';
import { Prisma, RescueAssignmentStatus, IncidentStatus, VerificationStatus, UserRole, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type {
  CreateRescueTeamInput,
  ListRescueTeamsQuery,
  CreateRescueAssignmentInput,
  ListRescueAssignmentsQuery,
  UpdateRescueAssignmentStatusInput
} from '../validators/rescueAssignment.validator.js';
import { ConflictError, NotFoundError, ForbiddenError, ValidationError } from '../utils/errors.js';
import type { AuthUser } from '../types/auth.types.js';

const ALLOWED_ASSIGNMENT_TRANSITIONS: Record<RescueAssignmentStatus, RescueAssignmentStatus[]> = {
  [RescueAssignmentStatus.UNASSIGNED]: [RescueAssignmentStatus.ASSIGNED],
  [RescueAssignmentStatus.ASSIGNED]: [
    RescueAssignmentStatus.ACKNOWLEDGED,
    RescueAssignmentStatus.CANCELLED,
    RescueAssignmentStatus.UNABLE_TO_RESPOND
  ],
  [RescueAssignmentStatus.ACKNOWLEDGED]: [
    RescueAssignmentStatus.EN_ROUTE,
    RescueAssignmentStatus.CANCELLED,
    RescueAssignmentStatus.UNABLE_TO_RESPOND
  ],
  [RescueAssignmentStatus.EN_ROUTE]: [
    RescueAssignmentStatus.ON_SCENE,
    RescueAssignmentStatus.CANCELLED
  ],
  [RescueAssignmentStatus.ON_SCENE]: [
    RescueAssignmentStatus.COMPLETED,
    RescueAssignmentStatus.CANCELLED
  ],
  [RescueAssignmentStatus.COMPLETED]: [],
  [RescueAssignmentStatus.CANCELLED]: [],
  [RescueAssignmentStatus.UNABLE_TO_RESPOND]: []
};

export class RescueAssignmentService {
  private prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? getPrismaClient();
  }

  async createTeam(input: CreateRescueTeamInput, user: AuthUser) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Only administrators can create rescue teams');
    }

    if (!exerciseJurisdiction()) throw new ForbiddenError('Team jurisdiction requires authorized provisioning.');
    const team = await this.prisma.rescueTeam.create({
      data: {
        id: input.id,
        name: input.name,
        teamType: input.teamType,
        isActive: input.isActive
      }
    });

    return team;
  }

  async listTeams(query: ListRescueTeamsQuery, caller?: AuthUser) {
    const whereClause: Prisma.RescueTeamWhereInput = await jurisdictionScope(this.prisma, caller, 'ASSIGN');
    if (query.teamType) {
      whereClause.teamType = query.teamType;
    }
    if (query.isActive !== undefined) {
      whereClause.isActive = query.isActive;
    }

    const teams = await this.prisma.rescueTeam.findMany({
      where: whereClause,
      orderBy: { name: 'asc' }
    });
    return teams.map(team => {
      const availability = team.availability ?? 'AVAILABLE';
      return {
        ...team,
        availability,
        status: !team.isActive ? 'OFFLINE' : availability,
        latitude: team.lastLatitude ?? null,
        longitude: team.lastLongitude ?? null,
        accuracyMeters: team.locationAccuracyMeters ?? null,
        locationUpdatedAt: team.locationUpdatedAt?.toISOString() ?? null,
        availabilityUpdatedAt: team.availabilityUpdatedAt?.toISOString() ?? null
      };
    });
  }

  async getMyTeam(user: AuthUser) {
    if (user.role !== UserRole.RESPONDER || !user.rescueTeamId) {
      throw new ForbiddenError('Responder rescue team membership is required.');
    }
    const team = await this.prisma.rescueTeam.findUnique({ where: { id: user.rescueTeamId } });
    if (!team || !team.isActive) {
      throw new NotFoundError('Rescue team not found.');
    }
    return {
      id: team.id,
      name: team.name,
      teamType: team.teamType,
      isActive: team.isActive,
      jurisdictionKey: team.jurisdictionKey ?? null,
      availability: team.availability ?? 'AVAILABLE',
      latitude: team.lastLatitude ?? null,
      longitude: team.lastLongitude ?? null,
      accuracyMeters: team.locationAccuracyMeters ?? null,
      locationUpdatedAt: team.locationUpdatedAt?.toISOString() ?? null,
      availabilityUpdatedAt: team.availabilityUpdatedAt?.toISOString() ?? null
    };
  }

  async updateMyAvailability(user: AuthUser, availability: RescueTeamAvailability) {
    const team = await this.getMyTeam(user);
    const now = new Date();
    const updated = await this.prisma.rescueTeam.update({
      where: { id: team.id },
      data: {
        availability,
        availabilityUpdatedAt: now
      }
    });
    const dto = {
      teamId: updated.id,
      id: updated.id,
      name: updated.name,
      teamName: updated.name,
      teamType: updated.teamType,
      isActive: updated.isActive,
      jurisdictionKey: updated.jurisdictionKey ?? null,
      availability: updated.availability,
      latitude: updated.lastLatitude ?? null,
      longitude: updated.lastLongitude ?? null,
      accuracyMeters: updated.locationAccuracyMeters ?? null,
      locationUpdatedAt: updated.locationUpdatedAt?.toISOString() ?? null,
      availabilityUpdatedAt: updated.availabilityUpdatedAt?.toISOString() ?? now.toISOString()
    };
    realtimeHub.publish({
      type: 'location.rescue_team',
      jurisdictionKey: dto.jurisdictionKey,
      rescueTeamId: dto.id,
      payload: {
        teamId: dto.id,
        teamName: dto.name,
        availability: dto.availability,
        latitude: dto.latitude,
        longitude: dto.longitude,
        accuracyMeters: dto.accuracyMeters,
        locationUpdatedAt: dto.locationUpdatedAt
      }
    });
    return dto;
  }

  async updateMyLocation(user: AuthUser, latitude: number, longitude: number, accuracyMeters?: number) {
    if (latitude === 0 && longitude === 0) {
      throw new ValidationError('Default (0, 0) coordinates are not allowed.');
    }
    const team = await this.getMyTeam(user);
    const now = new Date();
    const updated = await this.prisma.rescueTeam.update({
      where: { id: team.id },
      data: {
        lastLatitude: latitude,
        lastLongitude: longitude,
        locationAccuracyMeters: accuracyMeters ?? null,
        locationUpdatedAt: now
      }
    });
    const dto = {
      teamId: updated.id,
      id: updated.id,
      name: updated.name,
      teamName: updated.name,
      teamType: updated.teamType,
      isActive: updated.isActive,
      jurisdictionKey: updated.jurisdictionKey ?? null,
      availability: updated.availability,
      latitude: updated.lastLatitude ?? null,
      longitude: updated.lastLongitude ?? null,
      accuracyMeters: updated.locationAccuracyMeters ?? null,
      locationUpdatedAt: updated.locationUpdatedAt?.toISOString() ?? now.toISOString(),
      availabilityUpdatedAt: updated.availabilityUpdatedAt?.toISOString() ?? null
    };
    realtimeHub.publish({
      type: 'location.rescue_team',
      jurisdictionKey: dto.jurisdictionKey,
      rescueTeamId: dto.id,
      payload: {
        teamId: dto.id,
        teamName: dto.name,
        availability: dto.availability,
        latitude: dto.latitude,
        longitude: dto.longitude,
        accuracyMeters: dto.accuracyMeters,
        locationUpdatedAt: dto.locationUpdatedAt
      }
    });
    return dto;
  }

  async createAssignment(
    incidentId: string,
    input: CreateRescueAssignmentInput,
    user: AuthUser,
    requestId?: string
  ) {
    // 1. Authorization: Only coordinators (Operators / Admins) can assign teams
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.OPERATOR) {
      throw new ForbiddenError('Only coordinators (Operators/Admins) can assign rescue teams');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "incident_reports" WHERE "id" = ${incidentId} FOR UPDATE`;
      const incident = await tx.incidentReport.findUnique({ where: { id: incidentId } });
      if (!incident) throw new NotFoundError('Incident not found.');
      await lockStaffGrant(tx, user, incident.jurisdictionKey, 'ASSIGN');
      if (incident.status !== IncidentStatus.VERIFIED || incident.verificationStatus !== VerificationStatus.VERIFIED ||
          incident.latitude === null || incident.longitude === null || !incident.locationSource ||
          incident.locationSource === 'LAST_KNOWN') {
        throw new ConflictError('Verify the incident and establish its location before assigning a team.');
      }
      const team = await tx.rescueTeam.findUnique({ where: { id: input.rescueTeamId } });
      if (!exerciseJurisdiction() && team?.jurisdictionKey !== incident.jurisdictionKey) throw new NotFoundError('Rescue team not found.');
      if (!team?.isActive) throw new ValidationError('Select an active rescue team.');
      const assignment = await tx.rescueAssignment.create({
        data: {
          id: input.id,
          incidentId,
          rescueTeamId: team.id,
          status: RescueAssignmentStatus.ASSIGNED,
          assignedByUserId: user.id,
          notes: input.notes ?? null
        },
        include: {
          rescueTeam: true
        }
      });

      if (incident.status === IncidentStatus.VERIFIED) {
        await tx.incidentReport.update({
          where: { id: incident.id },
          data: { status: IncidentStatus.ASSIGNED }
        });

        await tx.incidentStatusHistory.create({
          data: {
            incidentId: incident.id,
            previousStatus: IncidentStatus.VERIFIED,
            newStatus: IncidentStatus.ASSIGNED,
            changedByUserId: user.id,
            reason: `Assigned rescue team '${team.name}'`,
            requestId: requestId ?? null
          }
        });
      }

      await queueNotice(tx, assignment.id, 'RESCUE_ASSIGNMENT', { assignment: assignment.id }, 3);
      await queueNotice(tx, assignment.id, 'RESCUE_ASSIGNMENT', { admin:true }, 2);
      if (incident.reporterId) await queueNotice(tx, assignment.id, 'RESCUE_ASSIGNMENT', { owner:incident.reporterId }, 2);
      return { assignment, jurisdictionKey: incident.jurisdictionKey ?? null };
    });

    realtimeHub.publish({
      type: 'assignment.created',
      jurisdictionKey: result.jurisdictionKey,
      rescueTeamId: result.assignment.rescueTeam.id,
      payload: {
        id: result.assignment.id,
        incidentId: result.assignment.incidentId,
        rescueTeamId: result.assignment.rescueTeam.id,
        status: result.assignment.status,
        assignedAt: result.assignment.assignedAt.toISOString()
      }
    });

    return {
      id: result.assignment.id,
      incidentId: result.assignment.incidentId,
      rescueTeam: {
        id: result.assignment.rescueTeam.id,
        name: result.assignment.rescueTeam.name,
        teamType: result.assignment.rescueTeam.teamType
      },
      status: result.assignment.status,
      assignedAt: result.assignment.assignedAt.toISOString(),
      notes: result.assignment.notes
    };
  }

  async getAssignmentById(id: string, caller?: AuthUser) {
    const assignment = await this.prisma.rescueAssignment.findFirst({
      where: { id, ...await this.assignmentScope(caller) },
      include: {
        rescueTeam: true,
        incident: { select: {
          id: true, incidentType: true, status: true, severity: true,
          description: true, latitude: true, longitude: true, locationSource: true,
          createdAt: true, receivedAt: true, verificationStatus: true
        } }
      }
    });

    if (!assignment) {
      throw new NotFoundError(`Rescue assignment '${id}' not found`);
    }

    return {
      id: assignment.id,
      incidentId: assignment.incidentId,
      incident: (staffRole(caller) && !exerciseJurisdiction()) || assignment.incident.status === 'RESOLVED'
        ? { ...assignment.incident, latitude: null, longitude: null, locationSource: null }
        : assignment.incident,
      rescueTeam: {
        id: assignment.rescueTeam.id,
        name: assignment.rescueTeam.name,
        teamType: assignment.rescueTeam.teamType
      },
      status: assignment.status,
      assignedAt: assignment.assignedAt.toISOString(),
      updatedAt: assignment.updatedAt.toISOString(),
      completedAt: assignment.completedAt ? assignment.completedAt.toISOString() : null,
      notes: assignment.notes
    };
  }

  async listAssignments(query: ListRescueAssignmentsQuery, caller?: AuthUser) {
    const limit = query.limit;
    const whereClause: Prisma.RescueAssignmentWhereInput = { AND: [await this.assignmentScope(caller)] };

    if (query.incidentId) {
      whereClause.incidentId = query.incidentId;
    }
    if (query.rescueTeamId) {
      whereClause.rescueTeamId = query.rescueTeamId;
    }
    if (query.status) {
      whereClause.status = query.status;
    }

    const records = await this.prisma.rescueAssignment.findMany({
      where: whereClause,
      take: limit + 1,
      cursor: query.cursor ? { id: query.cursor } : undefined,
      skip: query.cursor ? 1 : 0,
      orderBy: [{ assignedAt: 'desc' }, { id: 'desc' }],
      include: {
        rescueTeam: true,
        incident: { select: { triage: { select: { priority: true, assessedAt: true } } } }
      }
    });

    let nextCursor: string | null = null;
    if (records.length > limit) {
      records.pop();
      nextCursor = records.at(-1)?.id ?? null;
    }

    const items = records.map((record) => ({
      id: record.id,
      incidentId: record.incidentId,
      rescueTeam: {
        id: record.rescueTeam.id,
        name: record.rescueTeam.name,
        teamType: record.rescueTeam.teamType
      },
      status: record.status,
      triage: record.incident?.triage ?? null,
      assignedAt: record.assignedAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      completedAt: record.completedAt ? record.completedAt.toISOString() : null,
      notes: record.notes
    }));

    return { items, nextCursor };
  }

  private async assignmentScope(user?: AuthUser): Promise<Prisma.RescueAssignmentWhereInput> {
    if (staffRole(user)) return { incident: await jurisdictionScope(this.prisma, user, 'READ') };
    if (user?.role === UserRole.RESPONDER && user.rescueTeamId) {
      return { rescueTeamId: user.rescueTeamId, status: { in: ['ASSIGNED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'] } };
    }
    return { id: { in: [] } };
  }

  async updateAssignmentStatus(id: string, input: UpdateRescueAssignmentStatusInput, user: AuthUser, requestId?: string) {
    const target = await this.prisma.rescueAssignment.findFirst({
      where: { id, ...await this.assignmentScope(user) }, select: { incidentId: true }
    });
    if (!target) throw new NotFoundError('Rescue assignment not found.');
    if (user.role === UserRole.RESPONDER && input.status === 'CANCELLED') {
      throw new ForbiddenError('Contact the coordinating authority to cancel an assignment.');
    }
    if (user.role !== UserRole.RESPONDER && input.status !== 'CANCELLED') {
      throw new ForbiddenError('Only the assigned team can record acknowledgement and field progress.');
    }
    const outcome = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "incident_reports" WHERE "id" = ${target.incidentId} FOR UPDATE`;
      const assignment = await tx.rescueAssignment.findFirst({
        where: { id, ...await this.assignmentScope(user) }, include: { incident: true }
      });
      if (!assignment) throw new NotFoundError('Rescue assignment not found.');
      if (staffRole(user)) await lockStaffGrant(tx, user, assignment.incident.jurisdictionKey, 'ASSIGN');
      if (!ALLOWED_ASSIGNMENT_TRANSITIONS[assignment.status].includes(input.status)) {
        throw new ConflictError('Refresh the assignment and choose an available status transition.');
      }
      if (assignment.incident.status !== 'ASSIGNED' && assignment.incident.status !== 'IN_PROGRESS') {
        throw new ConflictError('This incident is no longer active for field updates.');
      }
      if (input.status === 'COMPLETED' && !input.notes?.trim()) {
        throw new ValidationError('Record the observed field evidence and reason for recommending resolution.');
      }
      const updated = await tx.rescueAssignment.update({
        where: { id },
        data: {
          status: input.status,
          completedAt: input.status === 'COMPLETED'
            ? new Date(Math.max(Date.now(), assignment.updatedAt.getTime() + 1)) : null,
          notes: input.notes ?? assignment.notes
        }
      });
      const previousStatus = assignment.incident.status;
      const nextStatus = input.status === 'EN_ROUTE' || input.status === 'ON_SCENE' ? IncidentStatus.IN_PROGRESS
        : input.status === 'CANCELLED' || input.status === 'UNABLE_TO_RESPOND' ? IncidentStatus.VERIFIED : previousStatus;
      if (nextStatus !== previousStatus) {
        await tx.incidentReport.update({ where: { id: target.incidentId }, data: { status: nextStatus } });
      }
      const history = await tx.incidentStatusHistory.create({
        data: {
          incidentId: target.incidentId, previousStatus, newStatus: nextStatus,
          changedByUserId: user.id, requestId,
          reason: `Team update: ${input.status}${input.notes ? ` — ${input.notes}` : ''}`
        }
      });
      await queueNotice(tx, history.id, 'TEAM_' + input.status, { admin:true }, 2);
      if (assignment.incident.reporterId) await queueNotice(tx, history.id, 'TEAM_' + input.status, { owner:assignment.incident.reporterId }, 2);
      return {
        dto: {
          id: updated.id,
          status: updated.status,
          updatedAt: updated.updatedAt.toISOString(),
          completedAt: updated.completedAt?.toISOString() ?? null
        },
        incidentId: assignment.incidentId,
        incidentStatus: nextStatus,
        jurisdictionKey: assignment.incident.jurisdictionKey ?? null,
        rescueTeamId: assignment.rescueTeamId
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });

    realtimeHub.publish({
      type: 'assignment.updated',
      jurisdictionKey: outcome.jurisdictionKey,
      rescueTeamId: outcome.rescueTeamId,
      payload: {
        id: outcome.dto.id,
        incidentId: outcome.incidentId,
        incidentStatus: outcome.incidentStatus,
        status: outcome.dto.status,
        updatedAt: outcome.dto.updatedAt
      }
    });

    return outcome.dto;
  }
}

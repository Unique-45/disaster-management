import { activeAssignments, exerciseJurisdiction, jurisdictionScope, lockStaffGrant, staffRole } from './jurisdiction.service.js';
import { queueNotice } from '../services/communication.service.js';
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
    RescueAssignmentStatus.DISPATCHED,
    RescueAssignmentStatus.CANCELLED,
    RescueAssignmentStatus.UNABLE_TO_RESPOND
  ],
  [RescueAssignmentStatus.DISPATCHED]: [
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

const readinessMaxAgeMs = 15 * 60_000;

async function requireTeamReadiness(
  tx: Prisma.TransactionClient,
  teamId: string,
  incidentType: string,
  jurisdictionKey: string,
  reservedSlots: number,
) {
  const now = Date.now();
  const readiness = await tx.rescueTeamReadiness.findUnique({
    where: { teamId },
    include: { team: { select: { isActive: true, jurisdictionKey: true } } }
  });
  if (!readiness?.available || !readiness.team.isActive || readiness.team.jurisdictionKey !== jurisdictionKey ||
      readiness.reportedAt.getTime() > now || now - readiness.reportedAt.getTime() >= readinessMaxAgeMs ||
      !Array.isArray(readiness.capabilities) || !readiness.capabilities.includes(incidentType)) {
    throw new ConflictError('Current availability and capability evidence is required for this team.');
  }
  const workload = await tx.rescueAssignment.count({
    where: { rescueTeamId: teamId, status: { in: [...activeAssignments] } }
  });
  if (workload - reservedSlots >= readiness.capacity) {
    throw new ConflictError('This team has no available capacity.');
  }
}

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
      orderBy: { name: 'asc' },
      include: {
        readiness: { select: { available: true, capacity: true, capabilities: true, reportedAt: true } },
        _count: { select: { assignments: { where: { status: { in: [...activeAssignments] } } } } }
      }
    });
    const now = Date.now();
    return teams.map(({ readiness, _count, ...team }) => ({
      ...team,
      status: !team.isActive ? 'OFFLINE'
        : !readiness || readiness.reportedAt.getTime() > now || now - readiness.reportedAt.getTime() >= readinessMaxAgeMs
          ? 'UNKNOWN'
          : readiness.available && readiness.capacity > _count.assignments ? 'AVAILABLE' : 'OFFLINE',
      readiness
    }));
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
      await tx.$queryRaw`SELECT id FROM incident_reports WHERE id = ${incidentId} FOR UPDATE`;
      const incident = await tx.incidentReport.findUnique({ where: { id: incidentId } });
      if (!incident) throw new NotFoundError('Incident not found.');
      await lockStaffGrant(tx, user, incident.jurisdictionKey, 'ASSIGN');
      if (incident.status !== IncidentStatus.VERIFIED || incident.verificationStatus !== VerificationStatus.VERIFIED ||
          incident.latitude === null || incident.longitude === null || !incident.locationSource ||
          incident.locationSource === 'LAST_KNOWN') {
        throw new ConflictError('Verify the incident and establish its location before assigning a team.');
      }
      if (!exerciseJurisdiction()) {
        await tx.$queryRaw`SELECT id FROM rescue_teams WHERE id = ${input.rescueTeamId} FOR UPDATE`;
      }
      const team = await tx.rescueTeam.findUnique({ where: { id: input.rescueTeamId } });
      if (!exerciseJurisdiction() && team?.jurisdictionKey !== incident.jurisdictionKey) throw new NotFoundError('Rescue team not found.');
      if (!team?.isActive) throw new ValidationError('Select an active rescue team.');
      if (!exerciseJurisdiction()) {
        await requireTeamReadiness(tx, team.id, incident.incidentType, team.jurisdictionKey!, 0);
      }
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
      await queueNotice(tx, assignment.id, 'RESCUE_ASSIGNMENT', { admin: true }, 2, undefined, incident.id);
      if (incident.reporterId) await queueNotice(tx, assignment.id, 'RESCUE_ASSIGNMENT', { owner:incident.reporterId, destination: { kind: 'INCIDENT', id: incident.id } }, 2);
      return assignment;
    });

    return {
      id: result.id,
      incidentId: result.incidentId,
      rescueTeam: {
        id: result.rescueTeam.id,
        name: result.rescueTeam.name,
        teamType: result.rescueTeam.teamType
      },
      status: result.status,
      assignedAt: result.assignedAt.toISOString(),
      notes: result.notes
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
        incident: { select: {
          incidentType: true, severity: true,
          triage: { select: { priority: true, assessedAt: true } }
        } }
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
      incidentType: record.incident.incidentType,
      severity: record.incident.severity,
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
      return { rescueTeamId: user.rescueTeamId, status: { in: [...activeAssignments] } };
    }
    return { id: { in: [] } };
  }

  async updateAssignmentStatus(id: string, input: UpdateRescueAssignmentStatusInput, user: AuthUser, requestId?: string) {
    const target = await this.prisma.rescueAssignment.findFirst({
      where: { id, ...await this.assignmentScope(user) }, select: { incidentId: true }
    });
    if (!target) throw new NotFoundError('Rescue assignment not found.');
    const coordination = input.status === 'CANCELLED' || input.status === 'DISPATCHED';
    if (coordination ? !staffRole(user) : user.role !== UserRole.RESPONDER) {
      throw new ForbiddenError(coordination
        ? 'Only the coordinating authority can record dispatch or cancel an assignment.'
        : 'Only the assigned team can record acknowledgement and field progress.');
    }
    if (input.status === 'DISPATCHED' && !input.notes?.trim()) {
      throw new ValidationError('Record dispatch evidence before marking the assignment dispatched.');
    }
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM incident_reports WHERE id = ${target.incidentId} FOR UPDATE`;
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
      if (input.status === 'DISPATCHED' && !exerciseJurisdiction()) {
        await tx.$queryRaw`SELECT id FROM rescue_teams WHERE id = ${assignment.rescueTeamId} FOR UPDATE`;
        if (!assignment.incident.jurisdictionKey) throw new NotFoundError();
        await requireTeamReadiness(tx, assignment.rescueTeamId, assignment.incident.incidentType, assignment.incident.jurisdictionKey, 1);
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
      if (input.status === 'DISPATCHED') {
        await queueNotice(tx, history.id, 'RESCUE_DISPATCH_RECORDED', { assignment: id }, 3, undefined, target.incidentId);
      }
      await queueNotice(tx, history.id, 'TEAM_' + input.status, { admin: true }, 2, undefined, target.incidentId);
      if (assignment.incident.reporterId) await queueNotice(tx, history.id, 'TEAM_' + input.status, { owner:assignment.incident.reporterId, destination: { kind: 'INCIDENT', id: target.incidentId } }, 2);
      return { id: updated.id, status: updated.status, updatedAt: updated.updatedAt.toISOString(),
        completedAt: updated.completedAt?.toISOString() ?? null };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }
}

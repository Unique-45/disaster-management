import { Prisma, RescueAssignmentStatus, IncidentStatus, UserRole, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type {
  CreateRescueTeamInput,
  ListRescueTeamsQuery,
  CreateRescueAssignmentInput,
  ListRescueAssignmentsQuery,
  UpdateRescueAssignmentStatusInput
} from '../validators/rescueAssignment.validator.js';
import { NotFoundError, ForbiddenError, ValidationError } from '../utils/errors.js';
import type { AuthUser } from '../types/auth.types.js';

const ALLOWED_ASSIGNMENT_TRANSITIONS: Record<RescueAssignmentStatus, RescueAssignmentStatus[]> = {
  [RescueAssignmentStatus.UNASSIGNED]: [RescueAssignmentStatus.ASSIGNED],
  [RescueAssignmentStatus.ASSIGNED]: [
    RescueAssignmentStatus.ACKNOWLEDGED,
    RescueAssignmentStatus.EN_ROUTE,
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
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.OPERATOR) {
      throw new ForbiddenError('Only operators and administrators can create rescue teams');
    }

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

  async listTeams(query: ListRescueTeamsQuery) {
    const whereClause: Prisma.RescueTeamWhereInput = {};
    if (query.teamType) {
      whereClause.teamType = query.teamType;
    }
    if (query.isActive !== undefined) {
      whereClause.isActive = query.isActive;
    }

    return this.prisma.rescueTeam.findMany({
      where: whereClause,
      orderBy: { name: 'asc' }
    });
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

    // 2. Validate incident exists
    const incident = await this.prisma.incidentReport.findUnique({
      where: { id: incidentId }
    });

    if (!incident) {
      throw new NotFoundError(`Incident '${incidentId}' not found`);
    }

    // 3. Validate rescue team exists and is active
    const team = await this.prisma.rescueTeam.findUnique({
      where: { id: input.rescueTeamId }
    });

    if (!team) {
      throw new NotFoundError(`Rescue team '${input.rescueTeamId}' not found`);
    }

    if (!team.isActive) {
      throw new ValidationError(`Rescue team '${team.name}' is currently inactive`);
    }

    // 4. Create assignment in transaction and advance incident status to ASSIGNED if currently VERIFIED
    const result = await this.prisma.$transaction(async (tx) => {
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

  async getAssignmentById(id: string) {
    const assignment = await this.prisma.rescueAssignment.findUnique({
      where: { id },
      include: {
        rescueTeam: true,
        incident: {
          select: {
            id: true,
            incidentType: true,
            status: true,
            severity: true,
            latitude: true,
            longitude: true
          }
        }
      }
    });

    if (!assignment) {
      throw new NotFoundError(`Rescue assignment '${id}' not found`);
    }

    return {
      id: assignment.id,
      incidentId: assignment.incidentId,
      incident: assignment.incident,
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

  async listAssignments(query: ListRescueAssignmentsQuery) {
    const limit = query.limit;
    const whereClause: Prisma.RescueAssignmentWhereInput = {};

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
      orderBy: { assignedAt: 'desc' },
      include: {
        rescueTeam: true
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
      rescueTeam: {
        id: record.rescueTeam.id,
        name: record.rescueTeam.name,
        teamType: record.rescueTeam.teamType
      },
      status: record.status,
      assignedAt: record.assignedAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      completedAt: record.completedAt ? record.completedAt.toISOString() : null,
      notes: record.notes
    }));

    return { items, nextCursor };
  }

  async updateAssignmentStatus(
    id: string,
    input: UpdateRescueAssignmentStatusInput,
    user: AuthUser
  ) {
    // Citizens cannot update rescue assignment status
    if (user.role === UserRole.CITIZEN) {
      throw new ForbiddenError('Citizens cannot update rescue assignment status');
    }

    const assignment = await this.prisma.rescueAssignment.findUnique({
      where: { id }
    });

    if (!assignment) {
      throw new NotFoundError(`Rescue assignment '${id}' not found`);
    }

    const currentStatus = assignment.status;
    const requestedStatus = input.status;

    // Validate transition per docs/STATUS_LIFECYCLE.md
    const allowed = ALLOWED_ASSIGNMENT_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(requestedStatus)) {
      throw new ValidationError(
        `Invalid assignment transition: Cannot transition from '${currentStatus}' to '${requestedStatus}'. Allowed: [${allowed.join(', ')}]`
      );
    }

    const isCompleted = requestedStatus === RescueAssignmentStatus.COMPLETED;

    const updated = await this.prisma.rescueAssignment.update({
      where: { id },
      data: {
        status: requestedStatus,
        completedAt: isCompleted ? new Date() : assignment.completedAt,
        notes: input.notes ?? assignment.notes
      }
    });

    return {
      id: updated.id,
      status: updated.status,
      completedAt: updated.completedAt ? updated.completedAt.toISOString() : null,
      updatedAt: updated.updatedAt.toISOString()
    };
  }
}

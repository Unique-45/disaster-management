import type { JurisdictionPermission, Prisma, PrismaClient } from '@prisma/client';
import type { AuthUser } from '../types/auth.types.js';
import { NotFoundError } from '../utils/errors.js';

export const exerciseJurisdiction = () => process.env.RESQ_LOCAL_DEMO === 'true' && process.env.NODE_ENV !== 'production';

export function staffRole(user?: AuthUser) {
  return user?.role === 'ADMIN' || user?.role === 'OPERATOR' ? user.role : undefined;
}

export const activeAssignments = ['ASSIGNED', 'DISPATCHED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'] as const;

export function activeGrant(now: Date): Prisma.StaffJurisdictionGrantWhereInput {
  return { revokedAt: null, validFrom: { lte: now }, expiresAt: { gt: now } };
}

export async function jurisdictionScope(
  db: PrismaClient | Prisma.TransactionClient, user: AuthUser | undefined, permission: JurisdictionPermission, allowExercise = true
): Promise<{ jurisdictionKey?: { in: string[] } }> {
  const role = staffRole(user);
  if (!role || !user) return { jurisdictionKey: { in: [] } };
  if (allowExercise && exerciseJurisdiction()) return {};
  const grants = await db.staffJurisdictionGrant.findMany({
    where: { userId: user.id, role, permission, ...activeGrant(new Date()) },
    select: { jurisdictionKey: true }
  });
  return { jurisdictionKey: { in: grants.map(grant => grant.jurisdictionKey) } };
}

export async function incidentScope(
  db: PrismaClient | Prisma.TransactionClient, user?: AuthUser, permission: JurisdictionPermission = 'READ'
): Promise<Prisma.IncidentReportWhereInput> {
  if (staffRole(user)) return jurisdictionScope(db, user, permission);
  if (user?.role === 'CITIZEN') return { reporterId: user.id };
  if (user?.role === 'RESPONDER' && user.rescueTeamId) {
    return { rescueAssignments: { some: { rescueTeamId: user.rescueTeamId, status: { in: [...activeAssignments] } } } };
  }
  return { id: { in: [] } };
}

export async function lockStaffGrant(
  tx: Prisma.TransactionClient, user: AuthUser, jurisdiction: string | null, permission: JurisdictionPermission, allowExercise = true
) {
  if (allowExercise && exerciseJurisdiction()) return;
  const role = staffRole(user);
  if (!role || !jurisdiction) throw new NotFoundError();
  const current = await tx.$queryRaw<{ userId: string }[]>`
    SELECT userId FROM staff_jurisdiction_grants
    WHERE userId = ${user.id} AND role = ${role} AND jurisdictionKey = ${jurisdiction}
      AND permission = ${permission} AND revokedAt IS NULL
      AND validFrom <= UTC_TIMESTAMP(3) AND expiresAt > UTC_TIMESTAMP(3)
    FOR SHARE
  `;
  if (!current.length) {
    console.warn(JSON.stringify({ event: 'staff_jurisdiction_denied', actorId: user.id, permission }));
    throw new NotFoundError();
  }
}

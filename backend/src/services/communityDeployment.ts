import { z } from 'zod';
import type { Prisma, PrismaClient, JurisdictionPermission } from '@prisma/client';
import { exerciseJurisdiction, lockStaffGrant, jurisdictionScope } from './jurisdiction.service.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

type Db = PrismaClient | Prisma.TransactionClient;
const area = z.object({
  jurisdictionKey: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  south: z.number().min(-90).max(90), north: z.number().min(-90).max(90),
  west: z.number().min(-180).max(180), east: z.number().min(-180).max(180),
  discoveryRadiusKm: z.number().positive().max(50).default(5),
  assistancePoints: z.number().int().positive().max(25).default(25)
}).strict().refine(config => config.south < config.north && config.west < config.east);

export function communityDeployment() {
  if (exerciseJurisdiction() || process.env.RESQ_COMMUNITY_ENABLED !== 'true') return undefined;
  try {
    const config = area.safeParse(JSON.parse(process.env.RESQ_COMMUNITY_AREA ?? 'null'));
    return config.success ? config.data : undefined;
  } catch { return undefined; }
}

export function communityEnabled() {
  return exerciseJurisdiction() || !!communityDeployment();
}

export function communityRecordScope() {
  const config = communityDeployment();
  return { communityJurisdiction: config?.jurisdictionKey ?? null };
}

export function withinCommunityArea(position: { latitude: number; longitude: number }) {
  const config = communityDeployment();
  return !config || (position.latitude >= config.south && position.latitude <= config.north &&
    position.longitude >= config.west && position.longitude <= config.east);
}

export async function requireCommunityAdmin(db: Db, actorId: string, permission: JurisdictionPermission) {
  const config = communityDeployment();
  if (!config || !(await jurisdictionScope(db, { id: actorId, role: 'ADMIN' }, permission))
    .jurisdictionKey?.in.includes(config.jurisdictionKey)) throw new ForbiddenError('A scoped community Admin grant is required.');
}

export async function lockCommunityAdmin(tx: Prisma.TransactionClient, actorId: string, permission: JurisdictionPermission) {
  const config = communityDeployment();
  if (!config) throw new NotFoundError();
  await lockStaffGrant(tx, { id: actorId, role: 'ADMIN' }, config.jurisdictionKey, permission);
}

export async function lockGroundReviewer(tx: Prisma.TransactionClient, actorId: string) {
  if (exerciseJurisdiction()) {
    const grants = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM users WHERE id = ${actorId} AND isActive = 1
      AND role = 'ADMIN' AND demoGroundReviewer = 1 FOR SHARE`;
    if (!grants.length) throw new ForbiddenError('An independent scoped Admin is required.');
  } else await lockCommunityAdmin(tx, actorId, 'REVIEW');
}

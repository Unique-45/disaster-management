import { z } from 'zod';
import { Prisma, type PrismaClient } from '@prisma/client';
import { communityDeployment } from './communityDeployment.js';
import { ConflictError, ValidationError } from '../utils/errors.js';

const admins = z.array(z.string().uuid()).min(1).max(25);
const reference = z.string().trim().min(1).max(191);
export const activationInput = z.object({
  policyVersion: z.string().regex(/^[a-zA-Z0-9_-]{1,45}$/),
  ownerApprovalRef: reference, termsRef: reference, reconciliationRef: reference, appealRef: reference,
  factFinders: admins, authorizers: admins, appealReviewers: admins,
  grantExpiresAt: z.string().datetime({ offset: true })
}).strict().refine(value => {
  const all = [...value.factFinders, ...value.authorizers, ...value.appealReviewers];
  return all.length === new Set(all).size;
}, { message: 'Use distinct Admin accounts for finding, authorization and appeal.' });

export async function activateCommunityPolicy(db: PrismaClient, input: unknown) {
  const area = communityDeployment();
  const parsed = activationInput.safeParse(input);
  if (!area || !parsed.success) throw new ValidationError('Provide an operational community area and complete, distinct Admin delegations.');
  const config = parsed.data;
  const expiresAt = new Date(config.grantExpiresAt);
  const ids = [...config.factFinders, ...config.authorizers, ...config.appealReviewers];
  return db.$transaction(async tx => {
    const [{ now }] = await tx.$queryRaw<{now: Date}[]>`SELECT UTC_TIMESTAMP(3) AS now`;
    if (expiresAt <= now) throw new ValidationError('Delegation expiry must be in the future.');
    await tx.$queryRaw`SELECT id FROM ground_reward_policy_changes WHERE id = 1 FOR UPDATE`;
    const users = await tx.user.count({
      where: { id: { in: ids }, role: 'ADMIN', isActive: true, accountLifecycleState: null,
        credential: { emailVerifiedAt: { not: null } } }
    });
    if (users !== ids.length) throw new ValidationError('Each delegate must already be a verified, active Admin.');
    const version = config.policyVersion;
    const penaltyRules = {
      points: 25, appealSeconds: 30 * 24 * 60 * 60, balanceRule: 'DECLINE_IN_FULL',
      approvalRef: config.ownerApprovalRef, termsRef: config.termsRef, reconciliationRef: config.reconciliationRef, appealRef: config.appealRef, factFinders: [...config.factFinders].sort(),
      authorizers: [...config.authorizers].sort(), appealReviewers: [...config.appealReviewers].sort()
    };
    const oldPenalty = await tx.groundPenaltyPolicy.findUnique({ where: { version } });
    if (oldPenalty) {
      const old = oldPenalty.rules as Record<string, unknown> | null;
      if (!oldPenalty.active || oldPenalty.jurisdictionKey !== area.jurisdictionKey || !old || Object.entries(penaltyRules).some(([key,value]) =>
        JSON.stringify(value) !== JSON.stringify(old[key]))) throw new ConflictError('This policy version already has a different activation.');
      return { version, effectiveAt: oldPenalty.effectiveAt, replay: true };
    }
    for (const userId of ids.sort()) {
      for (const permission of ['READ', 'REVIEW', 'NOTIFY'] as const) {
        const key = { userId, role: 'ADMIN' as const, jurisdictionKey: area.jurisdictionKey, permission };
        // An existing grant is managed independently. Activation cannot revive it.
        const existing = await tx.staffJurisdictionGrant.findUnique({ where: { userId_role_jurisdictionKey_permission: key } });
        if (existing?.revokedAt || (existing && (existing.validFrom > now || existing.expiresAt <= now))) {
          throw new ConflictError('A delegate has a revoked or inactive grant.');
        }
        if (!existing) await tx.staffJurisdictionGrant.create({ data: { ...key, validFrom: now, expiresAt } });
      }
    }
    await tx.groundRewardPolicyChange.create({ data: {
      state: 'ACTIVE', version: 'ground-v1', authority: area.jurisdictionKey, approvalRef: config.ownerApprovalRef,
      termsRef: config.termsRef, reconciliationRef: config.reconciliationRef, appealRef: config.appealRef, effectiveAt: now
    } });
    await tx.groundPenaltyPolicy.create({ data: { version, jurisdictionKey: area.jurisdictionKey, active: true, effectiveAt: now, rules: penaltyRules } });
    return { version, effectiveAt: now, replay: false };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

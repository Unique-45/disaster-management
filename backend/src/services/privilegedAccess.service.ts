import { createHmac } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { citizenRegistrationSchema, verifyCitizenEmailSchema } from '../validators/auth.validator.js';
import { hashPassword } from '../utils/password.js';
import { ConflictError, NotFoundError, UnauthorizedError } from '../utils/errors.js';
import type { AuthUser } from '../types/auth.types.js';
import { lockStaffGrant } from './jurisdiction.service.js';
import { decodeFactor, matchingStep, privilegedKey, sealFactor } from './privilegedFactor.js';

const mailbox = citizenRegistrationSchema.shape.email;
const token = verifyCitizenEmailSchema.shape.token;
const uuid = z.string().uuid();
const jurisdiction = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const permission = z.enum(['READ', 'LOCATION', 'REVIEW', 'ASSIGN', 'NOTIFY']);
const invitationDetails = {
  email: mailbox,
  displayName: z.string().trim().min(1).max(100),
  invitation: token,
  validDays: z.number().int().min(1).max(90).default(30)
};
export const delegationInput = z.discriminatedUnion('role', [
  z.object({ ...invitationDetails, role: z.literal('OPERATOR'), jurisdiction,
    permissions: z.array(permission).min(1).max(5) }).strict(),
  z.object({ ...invitationDetails, role: z.literal('RESPONDER'), jurisdiction, teamId: uuid }).strict()
]);
export const bootstrapInput = z.object({ ...invitationDetails, role: z.literal('ADMIN') }).strict();
export const enrollmentInput = citizenRegistrationSchema.extend({
  invitation: token, factor: z.string().regex(/^[A-Z2-7]{32}$/), code: z.string().regex(/^\d{6}$/)
}).strict();
export const accessChangeInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('SUSPEND') }).strict(),
  z.object({ action: z.literal('REENROLL'), invitation: token }).strict(),
  z.object({ action: z.literal('RENEW'), invitation: token, validDays: z.number().int().min(1).max(90) }).strict()
]);
export const adoptionInput = z.object({ invitation: token, userId: uuid,
  validDays: z.number().int().min(1).max(90).default(30) }).strict();

type Tx = Prisma.TransactionClient;
const inviteDigest = (secret: string) => createHmac('sha256', privilegedKey())
  .update('resq-staff-invitation/v1\0').update(secret).digest('hex');
const inviteExpires = (now: Date, validUntil: Date) =>
  new Date(Math.min(now.getTime() + 86_400_000, validUntil.getTime()));

function audit(tx: Tx, userId: string, actor: string, action: string, jurisdictionKey?: string | null) {
  return tx.privilegedAccessEvent.create({ data: { userId, actor, action, jurisdictionKey } });
}

export async function provisionPrivileged(db: PrismaClient,
  input: z.output<typeof delegationInput> | z.output<typeof bootstrapInput>, actor: AuthUser | string) {
  const digest = inviteDigest(input.invitation);
  try {
    return await db.$transaction(async tx => {
      const now = new Date();
      const jurisdictionKey = input.role === 'ADMIN' ? null : input.jurisdiction;
      const validUntil = new Date(now.getTime() + input.validDays * 86_400_000);
      if (typeof actor !== 'string') {
        if (input.role === 'ADMIN' || actor.role !== 'ADMIN' || !jurisdictionKey) throw new NotFoundError();
        await lockStaffGrant(tx, actor, jurisdictionKey, 'READ', false);
        await lockStaffGrant(tx, actor, jurisdictionKey, 'ASSIGN', false);
        const required = input.role === 'OPERATOR' ? [...new Set(['READ', 'ASSIGN', ...input.permissions])] : ['READ', 'ASSIGN'];
        const grants = await tx.staffJurisdictionGrant.findMany({ where: {
          userId: actor.id, role: 'ADMIN', jurisdictionKey, revokedAt: null, validFrom: { lte: now },
          expiresAt: { gte: validUntil }, permission: { in: required as ('READ' | 'ASSIGN' | 'LOCATION' | 'REVIEW' | 'NOTIFY')[] }
        }, select: { permission: true } });
        if (required.length !== grants.length) throw new NotFoundError('Delegation exceeds the current authority scope or expiry.');
        for (const grant of grants) await lockStaffGrant(tx, actor, jurisdictionKey, grant.permission, false);
      }
      if (input.role === 'RESPONDER') {
        const [team] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM rescue_teams WHERE id = ${input.teamId} AND jurisdictionKey = ${input.jurisdiction}
          AND isActive = TRUE FOR SHARE`;
        if (!team) throw new NotFoundError('An active rescue team in this jurisdiction is required.');
      }
      const user = await tx.user.create({ data: {
        isActive: false, displayName: input.displayName, role: input.role,
        rescueTeamId: input.role === 'RESPONDER' ? input.teamId : undefined,
        credential: { create: { emailAddress: input.email, emailLookupKey: Buffer.from(input.email, 'ascii') } },
        privilegedAccess: { create: { jurisdictionKey, validUntil, invitationDigest: digest,
          invitationExpires: inviteExpires(now, validUntil) } }
      }, select: { id: true, role: true, displayName: true } });
      if (input.role === 'OPERATOR') {
        await tx.staffJurisdictionGrant.createMany({ data: [...new Set(['READ', ...input.permissions] as const)].map(grant => ({
          userId: user.id, role: 'OPERATOR', permission: grant, jurisdictionKey: input.jurisdiction, validFrom: now, expiresAt: validUntil
        })) });
      }
      await audit(tx, user.id, typeof actor === 'string' ? actor : actor.id, 'INVITED', jurisdictionKey);
      return { ...user, jurisdictionKey, validUntil };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictError('The mailbox or invitation is already registered.');
    }
    throw error;
  }
}

export async function enrollPrivileged(db: PrismaClient, input: z.output<typeof enrollmentInput>) {
  const invalid = () => new UnauthorizedError('Invitation or authenticator code could not be verified.');
  const digest = inviteDigest(input.invitation);
  const pending = await db.privilegedAccess.findUnique({ where: { invitationDigest: digest },
    select: { userId: true, invitationExpires: true, validUntil: true } });
  if (!pending?.invitationExpires || pending.invitationExpires <= new Date() || pending.validUntil <= new Date()) throw invalid();
  const factor = decodeFactor(input.factor);
  const step = matchingStep(factor, input.code, new Date(), null);
  if (step === null) throw invalid();
  const passwordHash = await hashPassword(input.password);
  await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${pending.userId} FOR UPDATE`;
    const now = new Date();
    const current = await tx.privilegedAccess.findUnique({ where: { userId: pending.userId },
      include: { user: { include: { credential: true } } } });
    const account = current?.user;
    if (!current || current.invitationDigest !== digest || !current.invitationExpires ||
        current.invitationExpires <= now || current.validUntil <= now || current.suspendedAt ||
        !account || account.isActive || account.role === 'CITIZEN' || account.credential?.emailAddress !== input.email ||
        matchingStep(factor, input.code, now, null) !== step) throw invalid();
    await tx.userCredential.update({ where: { userId: account.id }, data: { passwordHash, emailVerifiedAt: now } });
    await tx.privilegedAccess.update({ where: { userId: account.id }, data: {
      invitationDigest: null, invitationExpires: null, factor: sealFactor(account.id, factor), lastStep: step
    } });
    await tx.user.update({ where: { id: account.id }, data: { isActive: true } });
    await audit(tx, account.id, account.id, 'ENROLLED', current.jurisdictionKey);
  });
}

export async function changePrivileged(db: PrismaClient, userId: string, input: z.output<typeof accessChangeInput>, actor: AuthUser | string) {
  const digest = input.action === 'SUSPEND' ? null : inviteDigest(input.invitation);
  try {
    await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      const access = await tx.privilegedAccess.findUnique({ where: { userId }, include: { user: true } });
      if (!access || access.user.role === 'CITIZEN') throw new NotFoundError();
      if (typeof actor !== 'string') {
        if (actor.id === userId || access.user.role === 'ADMIN' || !access.jurisdictionKey || input.action === 'RENEW') throw new NotFoundError();
        await lockStaffGrant(tx, actor, access.jurisdictionKey, 'READ', false);
        await lockStaffGrant(tx, actor, access.jurisdictionKey, 'ASSIGN', false);
        if (input.action === 'REENROLL') {
          const targetGrants = await tx.staffJurisdictionGrant.findMany({ where: { userId,
            jurisdictionKey: access.jurisdictionKey, revokedAt: null, expiresAt: { gt: new Date() } } });
          for (const grant of targetGrants) await lockStaffGrant(tx, actor, grant.jurisdictionKey, grant.permission, false);
        }
      }
      const now = new Date();
      const validUntil = input.action === 'RENEW' ? new Date(now.getTime() + input.validDays * 86_400_000) : access.validUntil;
      if (digest && validUntil <= now) throw new ConflictError('The appointment has expired.');
      await tx.user.update({ where: { id: userId }, data: { isActive: false } });
      await tx.authSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
      await tx.privilegedAccess.update({ where: { userId }, data: {
        validUntil, invitationDigest: digest, invitationExpires: digest ? inviteExpires(now, validUntil) : null,
        factor: null, lastStep: null, suspendedAt: digest ? null : now
      } });
      await audit(tx, userId, typeof actor === 'string' ? actor : actor.id, input.action, access.jurisdictionKey);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictError('The invitation is already registered.');
    }
    throw error;
  }
}

export async function adoptPrivileged(db: PrismaClient, input: z.output<typeof adoptionInput>, actor: string) {
  const digest = inviteDigest(input.invitation);
  await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${input.userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: input.userId },
      include: { credential: true, privilegedAccess: true, rescueTeam: true } });
    if (!user || user.role === 'CITIZEN' || !user.credential?.emailVerifiedAt) throw new NotFoundError();
    if (user.privilegedAccess) throw new ConflictError('The account already has managed privileged access.');
    const now = new Date();
    const validUntil = new Date(now.getTime() + input.validDays * 86_400_000);
    await tx.user.update({ where: { id: user.id }, data: { isActive: false } });
    await tx.authSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now } });
    await tx.privilegedAccess.create({ data: {
      userId: user.id, jurisdictionKey: user.rescueTeam?.jurisdictionKey, validUntil,
      invitationDigest: digest, invitationExpires: inviteExpires(now, validUntil)
    } });
    await audit(tx, user.id, actor, 'ADOPTED', user.rescueTeam?.jurisdictionKey);
  });
}

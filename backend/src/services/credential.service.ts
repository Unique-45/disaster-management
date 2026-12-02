import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { AccountLifecycleState, Prisma, UserRole, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type { VerificationEmailMessage, VerificationEmailTransport } from '../integrations/email/verificationEmailTransport.js';
import type { AuthAbuseService } from './authAbuse.service.js';
import { AppError, ConflictError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { citizenRegistrationSchema } from '../validators/auth.validator.js';

/** Compare password proof against an explicitly supplied hash. Returns only a match result. */
export function verifyCredential(password: unknown, storedHash: unknown): Promise<boolean> {
  return verifyPassword(password, storedHash);
}

export async function registerPendingCitizen(
  input: unknown,
  prisma?: Pick<PrismaClient, '$transaction'>
): Promise<{ userId: string }> {
  const registration = citizenRegistrationSchema.safeParse(input);
  if (!registration.success) {
    throw new ValidationError('Invalid citizen registration');
  }

  const { email, password } = registration.data;
  const passwordHash = await hashPassword(password);

  try {
    return await (prisma ?? getPrismaClient()).$transaction(async tx => {
      const user = await tx.user.create({
        data: { role: UserRole.CITIZEN, isActive: false, accountLifecycleState: AccountLifecycleState.PENDING_EMAIL_VERIFICATION },
        select: { id: true }
      });
      await tx.userCredential.create({
        data: {
          userId: user.id,
          emailAddress: email,
          emailLookupKey: Buffer.from(email, 'ascii'),
          passwordHash,
          emailVerifiedAt: null
        },
        select: { userId: true }
      });

      return { userId: user.id };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictError('Registration could not be completed.');
    }
    throw new ServiceUnavailableError('Registration could not be completed.');
  }
}

// OD-24 fixes the public lifetime. The existing internal helper also supports synthetic overrides.
const defaultVerificationLifetimeMs = 30 * 60 * 1_000;
const pendingState = AccountLifecycleState.PENDING_EMAIL_VERIFICATION;

// A well-formed synthetic Argon2id hash with the same work parameters as A1.
const dummyHash = `$argon2id$v=19$m=65536,t=3,p=4$${'A'.repeat(22)}$${'A'.repeat(43)}`;

async function lockUserState(tx: Prisma.TransactionClient, userId: string) {
  // The historical schema has no lifecycle column. Preserve its existing A3 behavior.
  const [user] = await tx.$queryRaw<Array<{ accountLifecycleState?: AccountLifecycleState | null }>>`
    SELECT * FROM "users" WHERE "id" = ${userId} FOR UPDATE
  `;
  return user;
}

export async function provePendingCitizenPassword(prisma: PrismaClient, email: string, password: string) {
  const credential = await prisma.userCredential.findUnique({
    where: { emailLookupKey: Buffer.from(email, 'ascii') },
    select: { userId: true, passwordHash: true, updatedAt: true, emailVerifiedAt: true,
      user: { select: { role: true, isActive: true, accountLifecycleState: true } } }
  });
  const candidate = credential?.user.role === UserRole.CITIZEN && !credential.user.isActive &&
    credential.user.accountLifecycleState === pendingState && credential.emailVerifiedAt === null
    ? credential.passwordHash : null;
  const usable = candidate && /^\$argon2id\$v=19\$m=65536,t=3,p=4\$[A-Za-z0-9+/]{21}[AQgw]\$[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]$/.test(candidate);
  const matched = await verifyCredential(password, usable ? candidate : dummyHash);
  return usable && matched && credential ? { userId: credential.userId, updatedAt: credential.updatedAt, passwordHash: candidate } : null;
}

export async function createPendingVerificationChallenge(
  prisma: PrismaClient, abuse: AuthAbuseService, userId: string, requestId: string,
  proof?: { updatedAt: Date; passwordHash: string }
): Promise<VerificationEmailMessage | null> {
  const token = randomBytes(32).toString('base64url');
  const tokenDigest = verificationTokenDigest(token);
  return prisma.$transaction(async tx => {
    const user = await lockUserState(tx, userId);
    if (user?.accountLifecycleState !== pendingState) return null;
    const credential = await tx.userCredential.findUnique({
      where: { userId, emailVerifiedAt: null, passwordHash: { not: null },
        user: { is: { role: UserRole.CITIZEN, isActive: false } } },
      select: { emailAddress: true, emailLookupKey: true, passwordHash: true, updatedAt: true }
    });
    if (!credential || (proof && (credential.updatedAt.getTime() !== proof.updatedAt.getTime() ||
      credential.passwordHash !== proof.passwordHash))) return null;
    const committedAt = await abuse.reserveChallenge(tx, credential.emailLookupKey);
    if (!committedAt) return null;
    const expiresAt = new Date(committedAt.getTime() + defaultVerificationLifetimeMs);
    await writeVerificationChallenge(tx, userId, tokenDigest, expiresAt);
    return { to: credential.emailAddress, token, expiresAt, correlationId: requestId };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

function verificationTokenDigest(token: string): Buffer<ArrayBuffer> {
  return createHash('sha256')
    .update('resqsafe360:citizen-email-verification:v1\0')
    .update(token)
    .digest();
}

async function writeVerificationChallenge(tx: Prisma.TransactionClient, userId: string, tokenDigest: Buffer<ArrayBuffer>, expiresAt: Date) {
  await tx.emailVerificationChallenge.upsert({
    where: { userId }, create: { userId, tokenDigest, expiresAt },
    update: { tokenDigest, expiresAt }, select: { userId: true }
  });
}

interface CitizenVerificationOptions {
  transport?: VerificationEmailTransport;
  prisma?: Pick<PrismaClient, '$transaction'>;
  lifetimeMs?: number;
}

function verificationUnavailable(
  correlationId: string,
  reason: 'transport_unconfigured' | 'challenge_persistence_failed' | 'provider_delivery_failed'
): AppError {
  console.error(JSON.stringify({ event: 'verification_email_unavailable', correlationId, reason }));
  return new AppError(503, 'VERIFICATION_DELIVERY_UNAVAILABLE', 'Verification email is temporarily unavailable.');
}

/** Internal continuation for a user ID returned by pending citizen registration. */
export async function sendCitizenVerificationChallenge(
  userId: string,
  { transport, prisma, lifetimeMs = defaultVerificationLifetimeMs }: CitizenVerificationOptions = {}
): Promise<void> {
  const correlationId = randomUUID();
  if (!transport) {
    throw verificationUnavailable(correlationId, 'transport_unconfigured');
  }

  const expiresAt = new Date(Date.now() + lifetimeMs);
  if (!Number.isSafeInteger(lifetimeMs) || lifetimeMs <= 0 || Number.isNaN(expiresAt.getTime())) {
    throw new ValidationError('Invalid verification challenge lifetime.');
  }

  const token = randomBytes(32).toString('base64url');
  const tokenDigest = verificationTokenDigest(token);

  let recipient: string;
  try {
    recipient = await (prisma ?? getPrismaClient()).$transaction(async tx => {
      const credential = await tx.userCredential.findUniqueOrThrow({
        where: {
          userId,
          emailVerifiedAt: null,
          passwordHash: { not: null },
          user: { is: { role: UserRole.CITIZEN, isActive: false } }
        },
        select: { emailAddress: true }
      });
      await writeVerificationChallenge(tx, userId, tokenDigest, expiresAt);
      return credential.emailAddress;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch {
    throw verificationUnavailable(correlationId, 'challenge_persistence_failed');
  }

  try {
    await transport.sendVerificationEmail({ to: recipient, token, expiresAt, correlationId });
  } catch {
    throw verificationUnavailable(correlationId, 'provider_delivery_failed');
  }
  console.info(JSON.stringify({ event: 'verification_email_accepted', correlationId }));
}

class IneligibleVerification extends Error {}

export async function verifyCitizenEmail(
  token: string,
  prisma?: Pick<PrismaClient, '$transaction'>
): Promise<boolean> {
  const tokenDigest = verificationTokenDigest(token);
  try {
    return await (prisma ?? getPrismaClient()).$transaction(async tx => {
      const challenge = await tx.emailVerificationChallenge.findUnique({
        where: { tokenDigest },
        select: { userId: true }
      });
      if (!challenge) return false;

      const user = await lockUserState(tx, challenge.userId);
      if (!user || user.accountLifecycleState === AccountLifecycleState.ADMIN_DEACTIVATED ||
        user.accountLifecycleState === AccountLifecycleState.VERIFIED_AWAITING_ACTIVATION) return false;

      const verifiedAt = new Date();
      const { count: consumed } = await tx.emailVerificationChallenge.deleteMany({
        where: { userId: challenge.userId, tokenDigest, expiresAt: { gt: verifiedAt } }
      });
      if (consumed !== 1) return false;

      const { count: verified } = await tx.userCredential.updateMany({
        where: {
          userId: challenge.userId,
          emailVerifiedAt: null,
          passwordHash: { not: null },
          user: { is: { role: UserRole.CITIZEN, isActive: false } }
        },
        data: { emailVerifiedAt: verifiedAt }
      });
      // Throw to roll back the deletion when the credential is no longer eligible.
      if (verified !== 1) throw new IneligibleVerification();
      if (user.accountLifecycleState === pendingState) {
        const { count } = await tx.user.updateMany({
          where: { id: challenge.userId, accountLifecycleState: pendingState, isActive: false, role: UserRole.CITIZEN },
          data: { accountLifecycleState: AccountLifecycleState.VERIFIED_AWAITING_ACTIVATION }
        });
        if (count !== 1) throw new IneligibleVerification();
      }
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  } catch (error) {
    if (error instanceof IneligibleVerification) return false;
    throw error;
  }
}

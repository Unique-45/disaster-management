import { createHash, randomBytes } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { hashPassword } from '../utils/password.js';

const hourMs = 60 * 60_000;
const lifetimeMs = 15 * 60_000;
const digest = (token: string) => createHash('sha256').update(token).digest();

async function lockEligibleCitizen(tx: Prisma.TransactionClient, userId: string) {
  // Serialize requests, consumption and credential changes with session issuance.
  const [user] = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "users" WHERE "id" = ${userId} AND "role" = 'CITIZEN'::"UserRole"
      AND "isActive" = true AND "accountLifecycleState" IS NULL FOR UPDATE
  `;
  if (!user) return null;
  const credential = await tx.userCredential.findUnique({ where: { userId },
    select: { emailAddress: true, emailVerifiedAt: true } });
  return credential?.emailVerifiedAt ? credential : null;
}

async function databaseTime(tx: Prisma.TransactionClient) {
  const [clock] = await tx.$queryRaw<{ now: Date }[]>`SELECT NOW() AS now`;
  return clock.now;
}

export async function requestPasswordReset(db: PrismaClient, email: string) {
  const account = await db.userCredential.findUnique({
    where: { emailLookupKey: Buffer.from(email, 'ascii') }, select: { userId: true }
  });
  if (!account) return null;
  return db.$transaction(async tx => {
    const { userId } = account;
    const credential = await lockEligibleCitizen(tx, userId);
    if (!credential || credential.emailAddress !== email) return null;

    const now = await databaseTime(tx);
    const current = await tx.citizenPasswordRecovery.findUnique({ where: { userId } });
    const requests = (current?.requests as number[] | undefined ?? []).filter(time => time > now.getTime() - hourMs);
    if (requests.length >= 3) return null;
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + lifetimeMs);
    const challenge = { tokenDigest: digest(token), expiresAt, requests: [...requests, now.getTime()] };
    await tx.citizenPasswordRecovery.upsert({ where: { userId }, create: { userId, ...challenge }, update: challenge });
    return { to: credential.emailAddress, token, expiresAt };
  });
}

export async function resetCitizenPassword(db: PrismaClient, token: string, password: string) {
  const tokenDigest = digest(token);
  const challenge = await db.citizenPasswordRecovery.findUnique({
    where: { tokenDigest }, select: { userId: true, expiresAt: true }
  });
  if (!challenge?.expiresAt || challenge.expiresAt <= new Date()) return false;
  const passwordHash = await hashPassword(password);
  return db.$transaction(async tx => {
    const { userId } = challenge;
    if (!await lockEligibleCitizen(tx, userId)) return false;
    const now = await databaseTime(tx);
    const consumed = await tx.citizenPasswordRecovery.updateMany({
      where: { userId, tokenDigest, expiresAt: { gt: now } },
      data: { tokenDigest: null, expiresAt: null }
    });
    if (consumed.count !== 1) return false;
    await tx.userCredential.update({ where: { userId }, data: { passwordHash } });
    await tx.authSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
    return true;
  });
}

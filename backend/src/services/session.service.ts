import { activeGrant, exerciseJurisdiction } from './jurisdiction.service.js';
import { createHmac } from 'node:crypto';
import { Prisma, UserRole, type PrismaClient, type RefreshTransport } from '@prisma/client';
import { loadConfig } from '../config/env.js';
import { AppError, ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { verifyPassword } from '../utils/password.js';
import { generateToken, verifyToken } from '../utils/token.js';
import { citizenAccessSeconds, citizenSessionSeconds, issueRefreshToken } from './citizenRefresh.service.js';
import type { AuthUser } from '../types/auth.types.js';
import { matchingStep, openFactor, privilegedKey, privilegedMfaRequired } from './privilegedFactor.js';

const sessionLifetimeSeconds = 8 * 60 * 60;
const failureWindowMs = 15 * 60 * 1000;
const dummyHash = `$argon2id$v=19$m=65536,t=3,p=4$${'A'.repeat(22)}$${'A'.repeat(43)}`;

const surfaceRoles = {
  citizen: [UserRole.CITIZEN],
  admin: [UserRole.ADMIN, UserRole.OPERATOR],
  rescue: [UserRole.RESPONDER]
} satisfies Record<string, UserRole[]>;

async function operatorScopeAvailable(db: PrismaClient | Prisma.TransactionClient, userId: string, now = new Date()) {
  if (exerciseJurisdiction()) return true;
  if (!privilegedMfaRequired() && process.env.STAFF_JURISDICTION_STAGING !== 'true') return false;
  return Boolean(await db.staffJurisdictionGrant.findFirst({
    where: { userId, role: 'OPERATOR', ...activeGrant(now) }, select: { userId: true }
  }));
}

export type SessionSurface = keyof typeof surfaceRoles;

export async function login(prisma: PrismaClient, email: string, password: string, surface: SessionSurface,
  transport: RefreshTransport = 'NATIVE', code?: string) {
  const mailbox = Buffer.from(email, 'ascii');
  const digest = createHmac('sha256', loadConfig().jwtSecret).update('login-mailbox\0').update(mailbox).digest();
  const outcome = await prisma.$transaction(async tx => {
    await tx.$executeRaw`
      INSERT INTO auth_abuse_buckets (scope, keyDigest, events, expiresAt)
      VALUES ('LOGIN_MAILBOX', ${digest}, JSON_ARRAY(), UTC_TIMESTAMP(3))
      ON DUPLICATE KEY UPDATE events = events
    `;
    const [bucket] = await tx.$queryRaw<{ events: number[] }[]>`
      SELECT events FROM auth_abuse_buckets WHERE scope = 'LOGIN_MAILBOX' AND keyDigest = ${digest} FOR UPDATE
    `;
    const now = new Date();
    const failures = bucket.events.filter(time => time > now.getTime() - failureWindowMs);
    if (failures.length >= 5) return { error: new AppError(429, 'RATE_LIMITED', 'Too many login attempts. Please try again later.') };
    const reject = async (error: AppError, userId?: string, jurisdictionKey?: string | null) => {
      failures.push(now.getTime());
      await tx.$executeRaw`
        UPDATE auth_abuse_buckets SET events = CAST(${JSON.stringify(failures)} AS JSON),
          expiresAt = ${new Date(now.getTime() + failureWindowMs)}
        WHERE scope = 'LOGIN_MAILBOX' AND keyDigest = ${digest}
      `;
      if (userId) await tx.privilegedAccessEvent.create({ data: { userId, actor: userId, action: 'MFA_REJECTED', jurisdictionKey } });
      return { error };
    };

    const credential = await tx.userCredential.findUnique({ where: { emailLookupKey: mailbox } });
    const matches = await verifyPassword(password, credential?.passwordHash ?? dummyHash);
    if (credential && matches) {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${credential.userId} FOR UPDATE`;
      const account = await tx.user.findUnique({
        where: { id: credential.userId },
        include: { credential: true, rescueTeam: { select: { isActive: true, jurisdictionKey: true } } }
      });
      if (account?.isActive && account.accountLifecycleState === null &&
          account.credential?.emailVerifiedAt && account.credential.passwordHash === credential.passwordHash &&
          (account.role !== UserRole.RESPONDER || account.rescueTeam?.isActive)) {
        if (account.role === UserRole.OPERATOR && !await operatorScopeAvailable(tx, account.id, now)) {
          return { error: new ForbiddenError('Operator jurisdiction is unavailable.') };
        }
        const allowed: readonly UserRole[] = surfaceRoles[surface];
        if (!allowed.includes(account.role)) return { error: new ForbiddenError('This account cannot access this application.') };
        let mfaVerifiedAt: Date | undefined;
        if (account.role !== UserRole.CITIZEN && privilegedMfaRequired()) {
          privilegedKey();
          const access = await tx.privilegedAccess.findUnique({ where: { userId: account.id } });
          if (!access?.factor || access.suspendedAt || access.validUntil <= now ||
              (account.role === UserRole.RESPONDER && access.jurisdictionKey !== account.rescueTeam?.jurisdictionKey)) {
            return { error: new ForbiddenError('Privileged enrollment or appointment is unavailable.') };
          }
          if (!code) return { error: new AppError(401, 'MFA_REQUIRED', 'Enter your authenticator code to sign in.') };
          const step = matchingStep(openFactor(account.id, access.factor), code, now, access.lastStep);
          if (step === null) return reject(new UnauthorizedError('Authenticator code could not be verified.'), account.id, access.jurisdictionKey);
          await tx.privilegedAccess.update({ where: { userId: account.id }, data: { lastStep: step } });
          await tx.privilegedAccessEvent.create({ data: { userId: account.id, actor: account.id,
            action: 'MFA_SIGN_IN', jurisdictionKey: access.jurisdictionKey } });
          mfaVerifiedAt = now;
        }
        if (account.role === UserRole.CITIZEN) {
          const active = await tx.authSession.findMany({
            where: { userId: account.id, role: UserRole.CITIZEN, revokedAt: null, expiresAt: { gt: now } },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { id: true }
          });
          if (active.length >= 2) await tx.authSession.updateMany({
            where: { id: { in: active.slice(1).map(session => session.id) } },
            data: { revokedAt: now }
          });
        }
        const citizen = account.role === UserRole.CITIZEN;
        const expiresAt = new Date(now.getTime() + (citizen ? citizenSessionSeconds : sessionLifetimeSeconds) * 1000);
        const session = await tx.authSession.create({ data: { userId: account.id, role: account.role, expiresAt, mfaVerifiedAt } });
        const user = { id: account.id, role: account.role, displayName: account.displayName };
        const refreshToken = citizen ? await issueRefreshToken(tx, session.id, transport) : undefined;
        return { user, sessionId: session.id, expiresAt, refreshToken };
      }
    }

    console.info(JSON.stringify({ event: 'credential_login_rejected', surface }));
    return reject(new UnauthorizedError('Email or password could not be verified.'));
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15_000 });

  if (outcome.error) throw outcome.error;
  return {
    user: outcome.user,
    sessionId: outcome.sessionId,
    token: generateToken(outcome.user, outcome.refreshToken ? citizenAccessSeconds : sessionLifetimeSeconds, outcome.sessionId),
    refreshToken: outcome.refreshToken,
    expiresAt: outcome.expiresAt.toISOString()
  };
}

export async function resolveSession(prisma: PrismaClient, token: string): Promise<AuthUser> {
  let proof: AuthUser;
  try {
    proof = verifyToken(token);
  } catch {
    throw new UnauthorizedError('Invalid or expired authorization token');
  }
  if (!proof.sessionId) throw new UnauthorizedError('Invalid or expired authorization token');
  const session = await prisma.authSession.findFirst({
    where: { id: proof.sessionId, userId: proof.id, role: proof.role, revokedAt: null, expiresAt: { gt: new Date() } },
    include: { user: { include: { credential: { select: { emailVerifiedAt: true } },
      rescueTeam: { select: { isActive: true, jurisdictionKey: true } } } } }
  });
  const account = session?.user;
  if (!session || !account?.isActive || account.accountLifecycleState !== null ||
      account.role !== session.role || (account.role === UserRole.OPERATOR && !await operatorScopeAvailable(prisma, account.id)) || !account.credential?.emailVerifiedAt ||
      (account.role === UserRole.RESPONDER && !account.rescueTeam?.isActive)) {
    throw new UnauthorizedError('Invalid or expired authorization token');
  }
  if (session.role !== UserRole.CITIZEN && privilegedMfaRequired()) {
    privilegedKey();
    const access = session.mfaVerifiedAt && await prisma.privilegedAccess.findUnique({ where: { userId: account.id },
      select: { factor: true, suspendedAt: true, validUntil: true, jurisdictionKey: true } });
    if (!access || !access.factor || access.suspendedAt || access.validUntil <= new Date() ||
        (session.role === UserRole.RESPONDER && access.jurisdictionKey !== account.rescueTeam?.jurisdictionKey)) {
      throw new UnauthorizedError('Invalid or expired authorization token');
    }
  }
  return {
    id: account.id, role: account.role, displayName: account.displayName,
    sessionId: session.id, rescueTeamId: account.rescueTeamId
  };
}

import { createHash, randomBytes } from 'node:crypto';
import { Prisma, type PrismaClient, type RefreshTransport } from '@prisma/client';
import { AppError, UnauthorizedError } from '../utils/errors.js';
import { generateToken, verifyToken } from '../utils/token.js';

export const citizenAccessSeconds = 15 * 60;
export const citizenSessionSeconds = 7 * 24 * 60 * 60;
const digestOf = (secret: string) => createHash('sha256').update(secret).digest();

export async function issueRefreshToken(tx: Prisma.TransactionClient, sessionId: string, transport: RefreshTransport) {
  const secret = randomBytes(32).toString('base64url');
  await tx.citizenRefreshToken.create({ data: { digest: digestOf(secret), sessionId, transport } });
  return secret;
}

export async function rotateCitizenRefresh(db: PrismaClient, secret: string, transport: RefreshTransport, expectedSessionId?: string) {
  const digest = digestOf(secret);
  const reference = await db.citizenRefreshToken.findUnique({ where: { digest }, select: { sessionId: true } });
  if (!reference || (expectedSessionId && reference.sessionId !== expectedSessionId)) throw new UnauthorizedError('Session unavailable.');
  return db.$transaction(async tx => {
    const { sessionId } = reference;
    const [locked] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM auth_sessions WHERE id = ${sessionId} FOR UPDATE`;
    if (!locked) throw new UnauthorizedError('Session unavailable.');
    const now = new Date();
    const session = await tx.authSession.findFirst({
      where: { id: sessionId, role: 'CITIZEN', revokedAt: null, expiresAt: { gt: now },
        user: { role: 'CITIZEN', isActive: true, accountLifecycleState: null,
          credential: { emailVerifiedAt: { not: null } } } },
      select: { expiresAt: true, user: { select: { id: true, role: true, displayName: true } } }
    });
    if (!session) throw new UnauthorizedError('Session unavailable.');
    const token = await tx.citizenRefreshToken.findUnique({ where: { digest } });
    if (!token || token.transport !== transport) throw new UnauthorizedError('Session unavailable.');
    if (token.consumedAt) {
      console.warn(JSON.stringify({ event: 'citizen_refresh_replay_denied' }));
      throw new AppError(401, 'REFRESH_REUSED', 'Session refresh was already used.');
    }
    const lifetime = Math.min(citizenAccessSeconds, Math.floor((session.expiresAt.getTime() - now.getTime()) / 1000));
    if (lifetime < 1) throw new UnauthorizedError('Session unavailable.');
    await tx.citizenRefreshToken.update({ where: { digest }, data: { consumedAt: now } });
    const refreshToken = await issueRefreshToken(tx, sessionId, transport);
    return {
      user: session.user,
      sessionId,
      token: generateToken(session.user, lifetime, sessionId),
      refreshToken,
      expiresAt: session.expiresAt.toISOString()
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

export async function endCitizenSession(db: PrismaClient, secret: string, transport: RefreshTransport,
  expectedSessionId?: string, accessToken?: string) {
  const digest = digestOf(secret);
  const reference = await db.citizenRefreshToken.findUnique({ where: { digest, transport }, select: { sessionId: true } });
  if (!reference) return;
  const { sessionId } = reference;
  if (expectedSessionId && sessionId !== expectedSessionId) throw new UnauthorizedError('Session unavailable.');
  await db.$transaction(async tx => {
    const [locked] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM auth_sessions WHERE id = ${sessionId} FOR UPDATE`;
    if (!locked) return;
    const token = await tx.citizenRefreshToken.findUnique({ where: { digest }, select: { consumedAt: true } });
    if (!token) return;
    if (token.consumedAt) {
      // A logout already in flight can still end the session when it proves possession
      // of its access token. A consumed refresh token alone grants no rights.
      try {
        const proof = verifyToken(accessToken ?? '');
        if (proof.role !== 'CITIZEN' || proof.sessionId !== sessionId) throw new Error();
      } catch {
        throw new UnauthorizedError('Session unavailable.');
      }
    }
    const revokedAt = new Date();
    await tx.authSession.updateMany({
      where: { id: sessionId, role: 'CITIZEN', revokedAt: null }, data: { revokedAt }
    });
    if (process.env.ANDROID_FCM_ENABLED === 'true') {
      await tx.$executeRaw`UPDATE push_bindings SET revokedAt = COALESCE(revokedAt, ${revokedAt}), androidToken = NULL
        WHERE sessionId = ${sessionId} AND android = TRUE AND (revokedAt IS NULL OR androidToken IS NOT NULL)`;
      await tx.pushAttempt.updateMany({ where: { binding: { sessionId, android: true }, state: 'QUEUED' },
        data: { state: 'CANCELLED' } });
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

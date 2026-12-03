import { z } from 'zod';
import { Router, type Request, type Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import { AuthController, createPublicRegistrationHandlers, type PublicRegistrationOptions } from '../controllers/auth.controller.js';
import { getPrismaClient } from '../db/client.js';
import { login } from '../services/session.service.js';
import { ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from '../utils/errors.js';
import { allowedCitizenOrigin } from '../middleware/citizenWebOrigin.js';
import { endCitizenSession, rotateCitizenRefresh } from '../services/citizenRefresh.service.js';
import { sessionLoginSchema, verifyCitizenEmailSchema } from '../validators/auth.validator.js';
import { optionalAuthenticate, requireAuth, authorize } from '../middleware/authenticate.js';
import { maximumProfilePhotoBase64Length, normalizeCitizenProfilePhoto } from '../services/citizenProfilePhoto.js';

const refreshCookie = '__Host-resq_refresh';
function expectedSession(req: Request) {
  const value = req.get('X-ResQ-Session-Id');
  if (value !== undefined && !z.string().uuid().safeParse(value).success) {
    throw new ValidationError('Invalid session reference.');
  }
  return value;
}

const cookieOptions = { httpOnly: true, secure: true, sameSite: 'strict', path: '/' } as const;

function checkWebSession(req: Request) {
  if (!allowedCitizenOrigin(req.get('Origin')) || req.get('X-ResQ-Session') !== 'web') {
    throw new ForbiddenError('Browser session origin could not be verified.');
  }
}

function readRefresh(req: Request) {
  const web = Boolean(req.get('Origin')) || req.get('X-ResQ-Session') !== undefined;
  if (web) {
    checkWebSession(req);
    if (req.body && Object.keys(req.body).length) throw new ValidationError('Unexpected browser session fields.');
    const matches = (req.get('Cookie') ?? '').split(';').map(item => item.trim())
      .filter(item => item.startsWith(refreshCookie + '='));
    const token = matches.length === 1 ? matches[0].slice(refreshCookie.length + 1) : undefined;
    return { web, token: verifyCitizenEmailSchema.shape.token.safeParse(token).data };
  }
  return { web, token: verifyCitizenEmailSchema.safeParse(req.body).data?.token };
}

function respondWithSession(res: Response, data: Awaited<ReturnType<typeof login>>, web: boolean) {
  const { refreshToken, ...access } = data;
  if (web && refreshToken) res.cookie(refreshCookie, refreshToken, { ...cookieOptions, expires: new Date(data.expiresAt) });
  res.json({ success: true, data: web ? access : data, requestId: res.locals.requestId });
}

export function createAuthRouter(_prismaClient?: PrismaClient): Router {
  const router = Router();
  const authController = new AuthController();

  router.post('/auth/token', authController.retireToken);
  router.get('/auth/me', optionalAuthenticate, requireAuth, authController.getMe);

  return router;
}

export const authRouter = createAuthRouter();

export function createVersionedAuthRouter(prismaClient?: PrismaClient, registration?: PublicRegistrationOptions): Router {
  const router = Router();
  const authController = new AuthController(prismaClient);

  router.post('/login', async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const input = sessionLoginSchema.safeParse(req.body);
      if (!input.success) throw new ValidationError('Invalid sign-in request.');
      const { email, password, surface, sessionTransport, code } = input.data;
      if (surface === 'citizen' && code) throw new ValidationError('Invalid sign-in request.');
      const web = sessionTransport === 'WEB';
      if (web) checkWebSession(req);
      if ((web && surface !== 'citizen') || (surface === 'citizen' && !web && req.get('Origin'))) {
        throw new ForbiddenError('This sign-in requires the configured citizen browser session.');
      }
      const data = await login(prismaClient ?? getPrismaClient(), email, password, surface, sessionTransport, code);
      respondWithSession(res, data, web);
    } catch (error) {
      next(error);
    }
  });
  router.post('/refresh', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { web, token } = readRefresh(req);
    if (!token) throw new UnauthorizedError('Session unavailable.');
    const data = await rotateCitizenRefresh(prismaClient ?? getPrismaClient(), token, web ? 'WEB' : 'NATIVE', expectedSession(req));
    respondWithSession(res, data, web);
  });
  router.post('/session/end', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { web, token } = readRefresh(req);
    if (token) await endCitizenSession(prismaClient ?? getPrismaClient(), token, web ? 'WEB' : 'NATIVE',
      expectedSession(req), /^Bearer (\S+)$/i.exec(req.get('Authorization') ?? '')?.[1]);
    if (web) res.clearCookie(refreshCookie, cookieOptions);
    res.json({ success: true, data: {}, requestId: res.locals.requestId });
  });

  router.get('/me', optionalAuthenticate, requireAuth, authController.getMe);
  const citizenOnly = [optionalAuthenticate, requireAuth, authorize('CITIZEN')];
  router.get('/profile', ...citizenOnly, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const user = await (prismaClient ?? getPrismaClient()).user.findUniqueOrThrow({
      where: { id: req.user!.id },
      select: { displayName: true, credential: { select: { emailAddress: true, emailVerifiedAt: true } },
        citizenProfilePhoto: { select: { jpeg: true } } }
    });
    const email = user.credential?.emailAddress;
    const maskedEmail = email ? email[0] + '***' + email.slice(email.lastIndexOf('@')) : null;
    res.json({ success: true, data: { displayName: user.displayName, maskedEmail,
      emailVerified: Boolean(user.credential?.emailVerifiedAt),
      photoBase64: user.citizenProfilePhoto ? Buffer.from(user.citizenProfilePhoto.jpeg).toString('base64') : null
    }, requestId: res.locals.requestId });
  });
  router.patch('/profile', ...citizenOnly, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const input = z.object({ displayName: z.string().trim().min(1).max(60)
      .regex(/^[^\p{Cc}]+$/u).nullable() }).strict().safeParse(req.body);
    if (!input.success) throw new ValidationError('Provide an optional display name of 1 to 60 characters.');
    const profile = await (prismaClient ?? getPrismaClient()).user.update({
      where: { id: req.user!.id }, data: input.data, select: { displayName: true }
    });
    res.json({ success: true, data: profile, requestId: res.locals.requestId });
  });
  router.patch('/profile/photo', ...citizenOnly, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const input = z.object({
      photoBase64: z.string().min(1).max(maximumProfilePhotoBase64Length).nullable()
    }).strict().safeParse(req.body);
    if (!input.success) throw new ValidationError('Provide a profile photograph or remove the existing photograph.');
    const userId = req.user!.id;
    const photos = (prismaClient ?? getPrismaClient()).citizenProfilePhoto;
    let photoBase64: string | null = null;
    if (input.data.photoBase64 === null) {
      await photos.deleteMany({ where: { userId } });
    } else {
      const jpeg = await normalizeCitizenProfilePhoto(input.data.photoBase64);
      const stored = Uint8Array.from(jpeg);
      await photos.upsert({ where: { userId }, create: { userId, jpeg: stored }, update: { jpeg: stored } });
      photoBase64 = jpeg.toString('base64');
    }
    res.json({ success: true, data: { photoBase64 }, requestId: res.locals.requestId });
  });
  router.get('/sessions', ...citizenOnly, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = req.user!;
    const sessions = await (prismaClient ?? getPrismaClient()).authSession.findMany({
      where: { userId: user.id, role: 'CITIZEN', revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, expiresAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
    });
    res.json({ success: true, data: {
      items: sessions.map(session => ({ ...session, current: session.id === user.sessionId }))
    }, requestId: res.locals.requestId });
  });
  router.post('/sessions/:id/revoke', ...citizenOnly, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const input = z.string().uuid().safeParse(req.params.id);
    if (!input.success) throw new ValidationError('Provide a valid session ID.');
    const user = req.user!;
    if (input.data === user.sessionId) throw new ValidationError('Use Sign out for this session.');
    const now = new Date();
    const result = await (prismaClient ?? getPrismaClient()).authSession.updateMany({
      where: { id: input.data, userId: user.id, role: 'CITIZEN', revokedAt: null, expiresAt: { gt: now } },
      data: { revokedAt: now }
    });
    if (result.count !== 1) throw new NotFoundError('Active session not found.');
    res.json({ success: true, data: { revoked: true }, requestId: res.locals.requestId });
  });
  router.post('/logout', optionalAuthenticate, requireAuth, async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      await (prismaClient ?? getPrismaClient()).authSession.updateMany({
        where: { id: req.user!.sessionId!, userId: req.user!.id, revokedAt: null },
        data: { revokedAt: new Date() }
      });
      res.json({ success: true, data: {}, requestId: res.locals.requestId });
    } catch (error) {
      next(error);
    }
  });

  router.post('/verify-email', authController.verifyEmail);
  if (registration) {
    const handlers = createPublicRegistrationHandlers(registration, prismaClient ? () => prismaClient : undefined);
    router.post('/register', handlers.register);
    router.post('/resend-verification', handlers.resend);
    if (registration.transport.sendPasswordResetEmail) {
      router.post('/password-reset/request', handlers.requestReset);
      router.post('/password-reset/complete', handlers.completeReset);
    }
  }

  return router;
}

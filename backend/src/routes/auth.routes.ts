import { z } from 'zod';
import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { AuthController, createPublicRegistrationHandlers, type PublicRegistrationOptions } from '../controllers/auth.controller.js';
import { getPrismaClient } from '../db/client.js';
import { login } from '../services/session.service.js';
import { ValidationError } from '../utils/errors.js';
import { sessionLoginSchema } from '../validators/auth.validator.js';
import { optionalAuthenticate, requireAuth, authorize } from '../middleware/authenticate.js';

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
      const { email, password, surface } = input.data;
      const data = await login(prismaClient ?? getPrismaClient(), email, password, surface);
      res.json({ success: true, data, requestId: res.locals.requestId });
    } catch (error) {
      next(error);
    }
  });
  router.get('/me', optionalAuthenticate, requireAuth, authController.getMe);
  const citizenOnly = [optionalAuthenticate, requireAuth, authorize('CITIZEN')];
  router.get('/profile', ...citizenOnly, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const user = await (prismaClient ?? getPrismaClient()).user.findUniqueOrThrow({
      where: { id: req.user!.id },
      select: { displayName: true, credential: { select: { emailAddress: true, emailVerifiedAt: true } } }
    });
    const email = user.credential?.emailAddress;
    const maskedEmail = email ? email[0] + '***' + email.slice(email.lastIndexOf('@')) : null;
    res.json({ success: true, data: { displayName: user.displayName, maskedEmail,
      emailVerified: Boolean(user.credential?.emailVerifiedAt) }, requestId: res.locals.requestId });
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
  }

  return router;
}

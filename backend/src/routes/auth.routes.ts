import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { AuthController } from '../controllers/auth.controller.js';
import { optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';

export function createAuthRouter(prismaClient?: PrismaClient): Router {
  const router = Router();
  const authController = new AuthController(prismaClient);

  router.post('/auth/token', authController.issueToken);
  router.get('/auth/me', optionalAuthenticate, requireAuth, authController.getMe);

  return router;
}

export const authRouter = createAuthRouter();

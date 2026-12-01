import { createHash } from 'node:crypto';
import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import { z } from 'zod';
import { facultyModelStatus, predictSyntheticPriority, priorityFeatures, validateSyntheticReport, validationFeatures } from '../integrations/facultyModel.js';
import { demoMailbox } from '../integrations/email/demoMailbox.js';
import { ConflictError, ValidationError } from '../utils/errors.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';

export function createOperationsRouter(prisma?: PrismaClient) {
  const router = Router();
  router.get('/accounts', optionalAuthenticate, requireAuth, authorize('ADMIN'), async (req, res) => {
    const accounts = await (prisma ?? getPrismaClient()).user.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100, select: {
        id: true, displayName: true, role: true, isActive: true, accountLifecycleState: true,
        rescueTeam: { select: { name: true } }, credential: { select: { emailVerifiedAt: true, emailAddress: true } }
      }
    });
    console.info(JSON.stringify({ event: 'admin_account_directory_read', actorId: req.user!.id, requestId: res.locals.requestId }));
    res.json({
      success: true, requestId: res.locals.requestId, data: { items: accounts.map(account => ({
        id: account.id, displayName: account.displayName, role: account.role, isActive: account.isActive,
        activationMailbox: demoMailbox() && account.accountLifecycleState === 'VERIFIED_AWAITING_ACTIVATION' &&
          account.credential?.emailAddress.endsWith('@resq-demo.invalid') ? account.credential.emailAddress : null,
        emailVerified: account.credential?.emailVerifiedAt != null,
        lifecycleState: account.accountLifecycleState, teamName: account.rescueTeam?.name ?? null
      })) }
    });
  });

  if (demoMailbox()) {
    router.post('/accounts/:id/activate', optionalAuthenticate, requireAuth, authorize('ADMIN'), async (req, res) => {
      const parsed = z.string().uuid().safeParse(req.params.id);
      if (!parsed.success) throw new ValidationError('Provide a valid account ID.');
      const id = parsed.data;
      const db = prisma ?? getPrismaClient();
      await db.$transaction(async tx => {
        const result = await tx.user.updateMany({
          where: { id, role: 'CITIZEN', isActive: false, accountLifecycleState: 'VERIFIED_AWAITING_ACTIVATION',
            credential: { emailVerifiedAt: { not: null }, emailAddress: { endsWith: '@resq-demo.invalid' } } },
          data: { accountLifecycleState: null, isActive: true }
        });
        if (result.count !== 1) throw new ConflictError('This citizen account is ineligible for activation.');
        await tx.citizenActivation.create({ data: { userId: id, adminId: req.user!.id, requestId: z.string().uuid().safeParse(res.locals.requestId).success
          ? res.locals.requestId : createHash('sha256').update(res.locals.requestId).digest('hex') } });
      });
      res.json({ success: true, data: { active: true }, requestId: res.locals.requestId });
    });
  }

  const advisoryAccess = [optionalAuthenticate, requireAuth, authorize('ADMIN', 'OPERATOR')];
  const validationInput = validationFeatures.extend({ synthetic: z.literal(true) });
  const priorityInput = priorityFeatures.extend({ synthetic: z.literal(true) });

  router.get('/predictions/status', ...advisoryAccess, async (_req, res) => {
    res.json({ success: true, requestId: res.locals.requestId, data: await facultyModelStatus() });
  });
  router.post('/predictions/validation', ...advisoryAccess, async (req, res) => {
    const input = validationInput.safeParse(req.body);
    if (!input.success) throw new ValidationError('Confirm use of synthetic data and enter 1–2,000 characters.');
    const { description } = input.data;
    const data = await validateSyntheticReport({ description });
    console.info(JSON.stringify({
      event: 'faculty_model_inferred', module: 'report_validation', actorId: req.user!.id, requestId: res.locals.requestId
    }));
    res.json({ success: true, requestId: res.locals.requestId, data });
  });
  router.post('/predictions/priority', ...advisoryAccess, async (req, res) => {
    const input = priorityInput.safeParse(req.body);
    if (!input.success) throw new ValidationError('Confirm use of synthetic data and enter values in the supported feature ranges.');
    const { synthetic: _synthetic, ...features } = input.data;
    const data = await predictSyntheticPriority(features);
    console.info(JSON.stringify({
      event: 'faculty_model_inferred', module: 'priority', actorId: req.user!.id, requestId: res.locals.requestId
    }));
    res.json({ success: true, requestId: res.locals.requestId, data });
  });
  return router;
}

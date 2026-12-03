import { createHash } from 'node:crypto';
import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import { z } from 'zod';
import { facultyModelStatus, predictSyntheticPriority, priorityFeatures, validateSyntheticReport, validationFeatures } from '../integrations/facultyModel.js';
import { demoMailbox } from '../integrations/email/demoMailbox.js';
import { areaRiskInput, evaluateAreaRisk } from '../services/areaRiskExercise.service.js';
import { teamMatchingInput, rankExerciseTeams } from '../services/teamMatchingExercise.service.js';
import { ConflictError, ForbiddenError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { exerciseJurisdiction } from '../services/jurisdiction.service.js';
import { privilegedMfaRequired } from '../services/privilegedFactor.js';

export function createOperationsRouter(prisma?: PrismaClient) {
  const router = Router();
  const citizenActivator = (id: string) => privilegedMfaRequired() &&
    (process.env.RESQ_CITIZEN_ACTIVATORS ?? '').split(',').some(value => value.trim() === id);
  router.get('/accounts', optionalAuthenticate, requireAuth, authorize('ADMIN'), async (req, res) => {
    if (!exerciseJurisdiction() && !citizenActivator(req.user!.id)) throw new ForbiddenError();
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
        activationAllowed: citizenActivator(req.user!.id) && account.role === 'CITIZEN' && !account.isActive &&
          account.accountLifecycleState === 'VERIFIED_AWAITING_ACTIVATION' && account.credential?.emailVerifiedAt != null,
        maskedMailbox: account.credential?.emailAddress.replace(/(^.).*(@[^@]+$)/, '$1***$2'),
        emailVerified: account.credential?.emailVerifiedAt != null,
        lifecycleState: account.accountLifecycleState, teamName: account.rescueTeam?.name ?? null
      })) }
    });
  });

  router.post('/accounts/:id/activate', optionalAuthenticate, requireAuth, authorize('ADMIN'), async (req, res) => {
      const exercise = Boolean(demoMailbox());
      if (!exercise && !citizenActivator(req.user!.id)) throw new ForbiddenError();
      const parsed = z.string().uuid().safeParse(req.params.id);
      if (!parsed.success) throw new ValidationError('Provide a valid account ID.');
      const id = parsed.data;
      const db = prisma ?? getPrismaClient();
      await db.$transaction(async tx => {
        const result = await tx.user.updateMany({
          where: { id, role: 'CITIZEN', isActive: false, accountLifecycleState: 'VERIFIED_AWAITING_ACTIVATION',
            credential: { emailVerifiedAt: { not: null }, ...(exercise && { emailAddress: { endsWith: '@resq-demo.invalid' } }) } },
          data: { accountLifecycleState: null, isActive: true }
        });
        if (result.count !== 1) throw new ConflictError('This citizen account is ineligible for activation.');
        await tx.citizenActivation.create({ data: { userId: id, adminId: req.user!.id, requestId: z.string().uuid().safeParse(res.locals.requestId).success
          ? res.locals.requestId : createHash('sha256').update(res.locals.requestId).digest('hex') } });
      });
      res.json({ success: true, data: { active: true }, requestId: res.locals.requestId });
  });

  const exerciseAccess = [optionalAuthenticate, requireAuth, authorize('ADMIN')];
  function exerciseDB() {
    if (process.env.RESQ_LOCAL_DEMO !== 'true' || process.env.NODE_ENV === 'production' ||
        process.env.AREA_EXERCISES_ENABLED !== 'true') {
      throw new ServiceUnavailableError('The synthetic intelligence workbench is unavailable.');
    }
    return prisma ?? getPrismaClient();
  }
  router.post('/intelligence-exercises/area', ...exerciseAccess, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const db = exerciseDB();
    const input = areaRiskInput.safeParse(req.body);
    if (!input.success) throw new ValidationError('Provide a valid synthetic area fixture.', input.error.issues.map(
      issue => ({ field: issue.path.join('.'), message: issue.message })
    ));
    const assessment = evaluateAreaRisk(input.data);
    const saved = await db.areaRiskExercise.create({
      data: { assessedById: req.user!.id, result: assessment }, select: { id: true, createdAt: true, result: true }
    });
    res.status(201).json({ success: true, data: saved, requestId: res.locals.requestId });
  });
  router.get('/intelligence-exercises/area', ...exerciseAccess, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const items = await exerciseDB().areaRiskExercise.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 25,
      select: { id: true, createdAt: true, result: true }
    });
    res.json({ success: true, data: { items }, requestId: res.locals.requestId });
  });
  router.post('/intelligence-exercises/matching', ...exerciseAccess, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    exerciseDB();
    const input = teamMatchingInput.safeParse(req.body);
    if (!input.success) throw new ValidationError('Provide a valid synthetic matching fixture.', input.error.issues.map(
      issue => ({ field: issue.path.join('.'), message: issue.message })
    ));
    const result = rankExerciseTeams(input.data);
    if (!result) throw new ValidationError('Fixture entity and route IDs must be unique.');
    res.json({ success: true, data: result, requestId: res.locals.requestId });
  });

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

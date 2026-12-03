import { queueNotice, communicationEnabled } from '../services/communication.service.js';
import { Prisma, type PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { caseCustodyRouter, activeGrant } from './caseCustody.js';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';
import type { AuthUser } from '../types/auth.types.js';

const uuid = z.string().uuid();
const ref = z.string().regex(/^exercise-[a-z0-9-]{1,60}$/);
const category = z.enum(['FOOD', 'DRINKING_WATER', 'SHELTER', 'ESSENTIAL_SUPPLIES']);
const quantity = z.number().int().min(1).max(10000);
const base = z.object({ synthetic: z.literal(true), id: uuid, reference: ref, area: ref });
const intake = z.discriminatedUnion('kind', [
  base.extend({ kind: z.literal('RELIEF'), category, unit: ref, quantity }).strict(),
  base.extend({ kind: z.literal('COMPENSATION') }).strict(),
  base.extend({ kind: z.literal('RECOVERY'), incidentId: uuid, dueAt: z.string().datetime({ offset: true }) }).strict()
]);
const stockInput = z.object({ synthetic: z.literal(true), category, agency: ref, area: ref, unit: ref, quantity }).strict();

const steps = {
  REQUEST_EVIDENCE: ['SUBMITTED', 'EVIDENCE_REQUESTED', 'ADMIN', 'COMPENSATION'],
  RESUBMIT: ['EVIDENCE_REQUESTED', 'SUBMITTED', 'CITIZEN', 'COMPENSATION'],
  APPROVE_APPLICATION: ['SUBMITTED', 'EXERCISE_APPROVED', 'ADMIN', 'COMPENSATION'],
  REJECT_APPLICATION: ['SUBMITTED', 'REJECTED', 'ADMIN', 'COMPENSATION'],
  APPEAL: ['REJECTED', 'APPEAL_PENDING', 'CITIZEN', 'COMPENSATION'],
  UPHOLD: ['APPEAL_PENDING', 'APPEAL_UPHELD', 'ADMIN', 'COMPENSATION'],
  REVERSE: ['APPEAL_PENDING', 'EXERCISE_APPROVED', 'ADMIN', 'COMPENSATION'],
  APPROVE_NEED: ['SUBMITTED', 'NEED_APPROVED', 'ADMIN', 'RELIEF'],
  REJECT_NEED: ['SUBMITTED', 'REJECTED', 'ADMIN', 'RELIEF'],
  RESERVE: ['NEED_APPROVED', 'ALLOCATED', 'ADMIN', 'RELIEF'],
  HANDOVER: ['ALLOCATED', 'HANDOVER_RECORDED', 'ADMIN', 'RELIEF'],
  CONFIRM_RECEIPT: ['HANDOVER_RECORDED', 'RECEIPT_CONFIRMED', 'CITIZEN', 'RELIEF'],
  RECONCILE: ['RECEIPT_CONFIRMED', 'RECONCILED', 'ADMIN', 'RELIEF'],
  START_MILESTONE: ['SUBMITTED', 'IN_PROGRESS', 'ADMIN', 'RECOVERY'],
  SUBMIT_MILESTONE: ['IN_PROGRESS', 'CLOSURE_REVIEW', 'ADMIN', 'RECOVERY'],
  CLOSE_MILESTONE: ['CLOSURE_REVIEW', 'CLOSED', 'ADMIN', 'RECOVERY']
} as const;
const action = z.object({
  revision: z.number().int().positive(),
  action: z.enum(Object.keys(steps) as [keyof typeof steps, ...(keyof typeof steps)[]]),
  reference: ref,
  citizenReason: ref.optional(),
  stockId: uuid.optional()
}).strict();

const fields = {
  id: true, kind: true, category: true, reference: true, area: true, unit: true,
  quantity: true, dueAt: true, status: true, revision: true, createdAt: true
} as const;

function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new ValidationError('Provide valid exercise identifiers and case fields.');
  return result.data;
}

function scope(user: AuthUser): Prisma.ReliefExerciseCaseWhereInput {
  if (user.role === 'ADMIN') return {};
  if (user.role === 'CITIZEN') return { ownerId: user.id };
  return { kind: 'RECOVERY', incident: { rescueAssignments: { some: {
    rescueTeamId: user.rescueTeamId ?? '', status: { in: ['ASSIGNED', 'DISPATCHED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'] }
  } } } };
}

export function createReliefExercisesRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();

  router.use(optionalAuthenticate, requireAuth, authorize('ADMIN', 'CITIZEN', 'RESPONDER'), (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (process.env.RESQ_LOCAL_DEMO !== 'true' || process.env.NODE_ENV === 'production' ||
        process.env.RELIEF_EXERCISES_ENABLED !== 'true') {
      return next(new ServiceUnavailableError('Relief and recovery exercise is unavailable.'));
    }
    next();
  });

  router.use('/:id/custody', caseCustodyRouter(db));

  router.get('/stock', authorize('ADMIN'), async (_req, res) => {
    const items = await db().reliefExerciseStock.findMany({
      select: { id: true, agency: true, area: true, unit: true, category: true, total: true, available: true, countedAt: true },
      orderBy: [{ countedAt: 'desc' }, { id: 'desc' }], take: 100
    });
    res.json({ success: true, data: { items, synthetic: true }, requestId: res.locals.requestId });
  });
  router.post('/stock', authorize('ADMIN'), async (req, res) => {
    const { synthetic: _synthetic, quantity, ...details } = parse(stockInput, req.body);
    const item = await db().reliefExerciseStock.create({
      data: { ...details, ownerId: req.user!.id, total: quantity, available: quantity },
      select: { id: true, available: true, countedAt: true }
    });
    res.status(201).json({ success: true, data: item, requestId: res.locals.requestId });
  });

  router.get('/', async (req, res) => {
    const cursor = req.query.cursor === undefined ? undefined : parse(uuid, req.query.cursor);
    const user = req.user!;
    const pageScope = req.query.queue === 'review' && user.role === 'ADMIN'
      ? { grants: { some: { subjectId: user.id, duty: 'REVIEWER', revokedAt: null, expiresAt: { gt: new Date() } } },
        status: { in: ['SUBMITTED', 'CLOSURE_REVIEW', 'APPEAL_PENDING'] } }
      : scope(user);
    if (cursor && !await db().reliefExerciseCase.findFirst({ where: { AND: [pageScope, { id: cursor }] }, select: { id: true } })) {
      throw new NotFoundError('Exercise history page not found.');
    }
    const rows = await db().reliefExerciseCase.findMany({
      where: pageScope, select: fields, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 26,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
    });
    const items = rows.slice(0, 25);
    res.json({ success: true, data: { items, nextCursor: rows.length > 25 ? items.at(-1)?.id : null, synthetic: true },
      requestId: res.locals.requestId });
  });

  router.get('/:id', async (req, res) => {
    const user = req.user!;
    const id = parse(uuid, req.params.id);
    const item = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM relief_exercise_cases WHERE id = ${id} FOR UPDATE`;
      const reviewer = user.role === 'ADMIN' && Boolean(await tx.caseDelegation.count({
        where: activeGrant(id, 'REVIEWER', user.id)
      }));
      const result = await tx.reliefExerciseCase.findFirst({
        where: { AND: [scope(user), { id }] },
        select: { ...fields, events: { select: { revision: true, action: true, createdAt: true,
          reference: reviewer, citizenReason: user.role !== 'RESPONDER', actorId: user.role === 'ADMIN' },
          orderBy: { revision: 'desc' }, take: 50 } }
      });
      if (result && reviewer) await tx.caseCustodyEvent.create({ data: { caseId: id, actorId: user.id, action: 'READ_REVIEW_HISTORY' } });
      return result;
    });
    if (!item) throw new NotFoundError('Exercise case not found.');
    res.json({ success: true, data: item, requestId: res.locals.requestId });
  });

  router.post('/', authorize('ADMIN', 'CITIZEN'), async (req, res) => {
    const { synthetic: _synthetic, ...input } = parse(intake, req.body);
    const user = req.user!;
    if ((input.kind === 'RECOVERY') !== (user.role === 'ADMIN')) throw new ForbiddenError('This case type is unavailable for your role.');
    const { id, kind, reference, area } = input;
    const details = input.kind === 'RELIEF' ? { category: input.category, unit: input.unit, quantity: input.quantity }
      : input.kind === 'RECOVERY' ? { incidentId: input.incidentId, dueAt: new Date(input.dueAt) } : {};
    const saved = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
      const prior = await tx.reliefExerciseCase.findFirst({ where: { id, ownerId: user.id },
        select: { ...fields, incidentId: true } });
      if (prior) {
        if (prior.kind !== kind || prior.reference !== reference || prior.area !== area ||
            prior.category !== ('category' in details ? details.category : null) ||
            prior.unit !== ('unit' in details ? details.unit : null) ||
            prior.quantity !== ('quantity' in details ? details.quantity : null) ||
            prior.incidentId !== ('incidentId' in details ? details.incidentId : null) ||
            (prior.dueAt?.getTime() ?? null) !== ('dueAt' in details ? details.dueAt!.getTime() : null)) {
          throw new ConflictError('Exercise ID already used with other details.');
        }
        const { incidentId: _incidentId, ...record } = prior;
        return { record, duplicate: true };
      }
      if (input.kind === 'RECOVERY' && !await tx.incidentReport.findUnique({
        where: { id: input.incidentId, verificationStatus: 'VERIFIED' }, select: { id: true }
      })) throw new NotFoundError('Verified exercise incident not found.');
      try {
        const record = await tx.reliefExerciseCase.create({
          data: { id, kind, reference, area, ownerId: user.id, ...details,
            events: { create: { revision: 1, actorId: user.id, action: 'SUBMIT', reference } } },
          select: fields
        });
        return { record, duplicate: false };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictError('Exercise ID already used.');
        }
        throw error;
      }
    });
    res.status(saved.duplicate ? 200 : 201).json({ success: true, data: saved, requestId: res.locals.requestId });
  });

  router.patch('/:id', authorize('ADMIN', 'CITIZEN'), async (req, res) => {
    const id = parse(uuid, req.params.id);
    const input = parse(action, req.body);
    const user = req.user!;
    const [from, to, role, kind] = steps[input.action];
    if (user.role !== role) throw new ForbiddenError('This case action is unavailable for your role.');
    if ((input.action === 'RESERVE') !== Boolean(input.stockId)) throw new ValidationError('Provide stock only for reservation.');
    const saved = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM relief_exercise_cases WHERE id = ${id} FOR UPDATE`;
      const current = await tx.reliefExerciseCase.findFirst({ where: { AND: [{ id }, scope(user)] } });
      if (!current) throw new NotFoundError('Exercise case not found.');
      if (current.revision !== input.revision || current.status !== from || current.kind !== kind) {
        throw new ConflictError('Refresh the exercise case before recording a new action.');
      }
      const review = ['REQUEST_EVIDENCE','APPROVE_APPLICATION','REJECT_APPLICATION','UPHOLD','REVERSE',
        'APPROVE_NEED','REJECT_NEED','CLOSE_MILESTONE'].includes(input.action);
      if (review && (current.ownerId === user.id ||
          !await tx.caseDelegation.count({ where: activeGrant(id, 'REVIEWER', user.id) }))) {
        throw new ForbiddenError('An active independent case reviewer assignment is required.');
      }
      if (kind === 'RECOVERY' && (input.action === 'CLOSE_MILESTONE') !== (user.id !== current.ownerId)) {
        throw new ForbiddenError('The milestone owner submits progress and another Admin closes it.');
      }
      if (input.action === 'UPHOLD' || input.action === 'REVERSE') {
        const original = await tx.reliefExerciseEvent.findFirst({ where: { caseId: id, action: 'REJECT_APPLICATION' },
          orderBy: { revision: 'desc' }, select: { actorId: true } });
        if (!original || original.actorId === user.id) throw new ForbiddenError('Another Admin must decide the appeal.');
      }
      const citizenDecision = kind === 'COMPENSATION' && review;
      if (citizenDecision !== Boolean(input.citizenReason)) throw new ValidationError('Compensation review requires a separate citizen-visible exercise reason.');
      // Record the exact evidence version used by this transition in the same commit.
      const category = kind === 'RECOVERY' ? 'TEAM_MILESTONE'
        : ['HANDOVER', 'CONFIRM_RECEIPT', 'RECONCILE'].includes(input.action) ? 'HANDOVER' : 'APPLICATION';
      const evidence = await tx.caseDocument.findFirst({ where: { caseId: id, category }, orderBy: { version: 'desc' }, select: { id: true, createdAt: true } });
      if (input.action === 'RESUBMIT') {
        const request = await tx.reliefExerciseEvent.findUniqueOrThrow({ where: { caseId_revision: { caseId: id, revision: current.revision } } });
        const previous = await tx.caseCustodyEvent.findFirst({ where: { caseId: id, action: 'EVIDENCE_REV_' + current.revision } });
        if (!evidence || evidence.createdAt < request.createdAt || previous?.resourceId === evidence.id) {
          throw new ConflictError('Upload a new supporting document for this evidence request.');
        }
      }
      if (evidence) await tx.caseCustodyEvent.create({ data: {
        caseId: id, actorId: user.id, action: 'EVIDENCE_REV_' + (current.revision + 1), resourceId: evidence.id
      } });
      if (input.stockId) {
        const required = current.quantity;
        if (!required) throw new ConflictError('Exercise need has no confirmed quantity.');
        const delegated = await tx.caseDelegation.count({ where: { ...activeGrant(id, 'CUSTODIAN', user.id), stockId: input.stockId } });
        const conflict = await tx.caseDelegation.count({ where: { caseId: id, duty: 'REVIEWER', subjectId: user.id } });
        if (conflict) throw new ForbiddenError('A case reviewer cannot reserve stock for the case.');
        const reserve = await tx.reliefExerciseStock.updateMany({
          where: { id: input.stockId, ...(delegated ? {} : { ownerId: user.id }), category: current.category!, unit: current.unit!,
            area: current.area, available: { gte: required } },
          data: { available: { decrement: required } }
        });
        if (reserve.count !== 1) throw new ConflictError('Stock, quantity, units or custodian do not match the approved need.');
      }
      if (input.action === 'HANDOVER' || input.action === 'RECONCILE') {
        const custodian = await tx.reliefExerciseStock.findUnique({
          where: { id: current.stockId! }, select: { ownerId: true }
        });
        const delegated = await tx.caseDelegation.count({ where: { ...activeGrant(id, 'CUSTODIAN', user.id), stockId: current.stockId } });
        if (!custodian || (custodian.ownerId !== user.id && !delegated) ||
            await tx.caseDelegation.count({ where: { caseId: id, duty: 'REVIEWER', subjectId: user.id } })) throw new ForbiddenError('Only the exercise custodian may record that action.');
      }
      await queueNotice(tx, id + ':' + input.revision, kind + '_' + to, { owner:current.ownerId });
      if (communicationEnabled() && kind === 'RECOVERY' && current.incidentId) {
        const teams = await tx.rescueAssignment.findMany({where:{incidentId:current.incidentId,status:{in:['ASSIGNED','DISPATCHED','ACKNOWLEDGED','EN_ROUTE','ON_SCENE']}},select:{id:true}});
        for (const team of teams) await queueNotice(tx,id + ':' + input.revision,'RECOVERY_MILESTONE_UPDATED',{assignment:team.id});
      }
      return tx.reliefExerciseCase.update({
        where: { id }, data: { revision: { increment: 1 }, status: to, stockId: input.stockId,
          events: { create: { revision: current.revision + 1, actorId: user.id, action: input.action, reference: input.reference, citizenReason: input.citizenReason } } },
        select: fields
      });
    });
    res.json({ success: true, data: saved, requestId: res.locals.requestId });
  });
  return router;
}

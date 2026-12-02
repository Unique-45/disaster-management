import { queueNotice, communicationEnabled } from '../services/communication.service.js';
import { Prisma, type PrismaClient } from '@prisma/client';
import { sealEvidence, openEvidence } from '../services/exerciseEvidence.js';
import { Router } from 'express';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import type { AuthUser } from '../types/auth.types.js';
import { ConflictError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const uuid = z.string().uuid();
const exerciseReference = z.string().regex(/^exercise-[a-z0-9-]{1,60}$/);
const intake = z.object({ id: uuid, alias: exerciseReference, area: exerciseReference, synthetic: z.literal(true) }).strict();
const transition = z.object({
  revision: z.number().int().min(1),
  action: z.enum(['ASSIGN', 'SIGHTING', 'CONFIRM_MATCH', 'REJECT_SIGHTING', 'CLOSE', 'REOPEN']),
  exerciseReference,
  teamId: uuid.optional()
}).strict();

const statusForAction = {
  ASSIGN: 'SEARCHING', SIGHTING: 'SIGHTING_PENDING', CONFIRM_MATCH: 'MATCH_CONFIRMED',
  REJECT_SIGHTING: 'SEARCHING', CLOSE: 'CLOSED', REOPEN: 'SUBMITTED'
} as const;
const preconditions: Record<keyof typeof statusForAction, readonly string[]> = {
  ASSIGN: ['SUBMITTED', 'SEARCHING'], SIGHTING: ['SEARCHING'], CONFIRM_MATCH: ['SIGHTING_PENDING'],
  REJECT_SIGHTING: ['SIGHTING_PENDING'], CLOSE: ['MATCH_CONFIRMED'], REOPEN: ['CLOSED']
};

function parse<T extends z.ZodTypeAny>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw new ValidationError('Provide a valid exercise reference and case fields.');
  return result.data;
}

function scope(user: AuthUser): Prisma.MissingPersonExerciseWhereInput {
  if (user.role === 'ADMIN') return {};
  if (user.role === 'CITIZEN') return { reporterId: user.id };
  if (user.role === 'RESPONDER' && user.rescueTeamId) {
    return { teamId: user.rescueTeamId, status: { in: ['SEARCHING', 'SIGHTING_PENDING'] } };
  }
  return { id: { in: [] } };
}

const publicFields = {
  id: true, alias: true, area: true, status: true, revision: true, createdAt: true
} as const;

export function createMissingPersonExercisesRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();
  const access = [optionalAuthenticate, requireAuth, authorize('CITIZEN', 'ADMIN', 'RESPONDER')];
  router.use(...access, (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (process.env.RESQ_LOCAL_DEMO !== 'true' || process.env.NODE_ENV === 'production' ||
        process.env.MISSING_PERSON_EXERCISES_ENABLED !== 'true') {
      return next(new ServiceUnavailableError('Missing-person exercise is unavailable.'));
    }
    next();
  });

  router.get('/', async (req, res) => {
    const user = req.user!;
    const items = await db().missingPersonExercise.findMany({
      where: scope(user), select: publicFields, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50
    });
    res.json({ success: true, requestId: res.locals.requestId, data: { synthetic: true, items } });
  });

  router.get('/:id', async (req, res) => {
    const user = req.user!;
    const id = parse(uuid, req.params.id);
    const item = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "missing_person_exercises" WHERE "id" = ${id} FOR UPDATE`;
      const record = await tx.missingPersonExercise.findFirst({
        where: { AND: [scope(user), { id }] }, select: { ...publicFields, events: {
          select: { action: true, revision: true, createdAt: true, actorId: user.role === 'ADMIN',
            exerciseReference: user.role === 'ADMIN', protectedReference: user.role === 'ADMIN' },
          orderBy: { revision: 'desc' }, take: 50
        } }
      });
      if (!record) return null;
      const assignment = user.role === 'ADMIN' && await tx.missingPersonExerciseEvent.findFirst({
        where: { caseId: id, action: { in: ['ASSIGN','REOPEN'] } }, orderBy: { revision: 'desc' }
      });
      const canRead = assignment && assignment.action === 'ASSIGN' && assignment.actorId === user.id;
      const events = record.events.map(({ protectedReference, ...event }) => {
        if (event.action !== 'SIGHTING') return event;
        return { ...event, exerciseReference: canRead ? protectedReference
          ? openEvidence(protectedReference, [id, event.revision, event.actorId].join('/')) : event.exerciseReference : undefined };
      });
      await tx.caseCustodyEvent.create({ data: { missingPersonId: id, actorId: user.id, action: canRead ? 'READ_REVIEW_HISTORY' : 'READ_SCOPED_HISTORY' } });
      return { ...record, events };
    });
    if (!item) throw new NotFoundError('Exercise case not found.');
    res.json({ success: true, data: item, requestId: res.locals.requestId });
  });

  router.post('/', authorize('CITIZEN'), async (req, res) => {
    const input = parse(intake, req.body);
    const reporterId = req.user!.id;
    const item = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${reporterId} FOR UPDATE`;
      const existing = await tx.missingPersonExercise.findFirst({
        where: { reporterId, id: input.id }, select: publicFields
      });
      if (existing) {
        if (existing.alias !== input.alias || existing.area !== input.area) throw new ConflictError('Exercise ID already used.');
        return { record: existing, duplicate: true };
      }
      try {
        const record = await tx.missingPersonExercise.create({
          data: { id: input.id, reporterId, alias: input.alias, area: input.area,
            events: { create: { revision: 1, actorId: reporterId, action: 'SUBMIT', exerciseReference: input.alias } } },
          select: publicFields
        });
        return { record, duplicate: false };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictError('Exercise ID already used.');
        }
        throw error;
      }
    });
    res.status(item.duplicate ? 200 : 201).json({ success: true, data: item, requestId: res.locals.requestId });
  });

  router.patch('/:id', authorize('ADMIN', 'RESPONDER'), async (req, res) => {
    const user = req.user!;
    const id = parse(uuid, req.params.id);
    const input = parse(transition, req.body);
    const action = input.action;
    if ((user.role === 'RESPONDER') !== (action === 'SIGHTING')) {
      throw new ValidationError('This exercise action is unavailable for your role.');
    }
    if ((action === 'ASSIGN') !== Boolean(input.teamId)) throw new ValidationError('Provide a team only for assignment.');
    const record = await db().$transaction(async tx => {
      const current = await tx.missingPersonExercise.findFirst({
        where: { AND: [{ id }, scope(user)] }, select: { status: true, reporterId:true }
      });
      if (!current) throw new NotFoundError('Exercise case not found.');
      if (['CONFIRM_MATCH', 'REJECT_SIGHTING'].includes(action) && current.status === 'SIGHTING_PENDING') {
        const assignment = await tx.missingPersonExerciseEvent.findFirst({ where: { caseId: id, action: 'ASSIGN' }, orderBy: { revision: 'desc' } });
        if (assignment?.actorId !== user.id) throw new NotFoundError('Assigned sighting review unavailable.');
      }
      if (!preconditions[action].includes(current.status)) throw new ConflictError('Exercise action is not valid in this state.');
      if (input.teamId && !await tx.rescueTeam.findFirst({
        where: { id: input.teamId, isActive: true }, select: { id: true }
      })) throw new ValidationError('Select an active exercise team.');
      const updated = await tx.missingPersonExercise.updateMany({
        where: { AND: [{ id, revision: input.revision, status: current.status }, scope(user)] },
        data: { status: statusForAction[action], revision: { increment: 1 },
          teamId: action === 'REOPEN' ? null : input.teamId }
      });
      if (updated.count !== 1) throw new ConflictError('Exercise case changed. Refresh before retrying.');
      await tx.missingPersonExerciseEvent.create({
        data: { caseId: id, revision: input.revision + 1, actorId: user.id, action,
          exerciseReference: action === 'SIGHTING' ? 'exercise-protected-sighting' : input.exerciseReference,
          protectedReference: action === 'SIGHTING' ? sealEvidence(input.exerciseReference,
            [id, input.revision + 1, user.id].join('/')) : undefined }
      });
      await queueNotice(tx, id + ':' + input.revision, 'PRIVATE_CASE_UPDATED', { owner:current.reporterId });
      return tx.missingPersonExercise.findUniqueOrThrow({ where: { id }, select: publicFields });
    });
    res.json({ success: true, data: record, requestId: res.locals.requestId });
  });
  return router;
}

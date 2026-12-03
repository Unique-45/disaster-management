import { createHash, randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient, ReliefExerciseCase } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod';
import type { AuthUser } from '../types/auth.types.js';
import { sealEvidence, openEvidence } from '../services/exerciseEvidence.js';
import { authorize } from '../middleware/authenticate.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

type Tx = Prisma.TransactionClient;
const uuid = z.string().uuid();
const ref = z.string().regex(/^exercise-[a-z0-9-]{1,60}$/);
const assign = z.object({
  duty: z.enum(['CUSTODIAN', 'REVIEWER']), subjectId: uuid, purpose: ref,
  expiresAt: z.string().datetime({ offset: true }), stockId: uuid.optional()
}).strict();
const upload = z.object({
  category: z.enum(['APPLICATION', 'HANDOVER', 'TEAM_MILESTONE']),
  previousVersion: z.number().int().nonnegative(), mediaType: z.literal('text/plain'),
  content: z.string().min(1).max(8192).regex(/^exercise-[a-z0-9-]+(?:\nexercise-[a-z0-9-]+)*$/)
}).strict();
const meta = { id: true, category: true, version: true, createdAt: true } as const;

export function activeGrant(caseId: string, duty: string, subjectId?: string) {
  return { caseId, duty, subjectId, revokedAt: null, expiresAt: { gt: new Date() } };
}
function parse<T extends z.ZodTypeAny>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw new ValidationError('Invalid exercise fields or unsupported document. Use exercise-prefixed text lines up to 8 KiB.');
  return result.data;
}
function audit(tx: Tx, caseId: string, actorId: string, action: string, resourceId?: string) {
  return tx.caseCustodyEvent.create({ data: { caseId, actorId, action, resourceId } });
}
async function hasCustody(tx: Tx, item: ReliefExerciseCase, user: AuthUser) {
  if (user.role !== 'ADMIN' || item.kind !== 'RELIEF') return false;
  const delegated = await tx.caseDelegation.count({ where: {
    ...activeGrant(item.id, 'CUSTODIAN', user.id), ...(item.stockId && { stockId: item.stockId })
  } });
  if (delegated) return true;
  return Boolean(item.stockId && await tx.reliefExerciseStock.count({ where: { id: item.stockId, ownerId: user.id } }) &&
    !await tx.caseDelegation.count({ where: { caseId: item.id, duty: 'REVIEWER', subjectId: user.id } }));
}
async function categories(tx: Tx, item: ReliefExerciseCase, user: AuthUser) {
  if (user.role === 'CITIZEN' && item.ownerId === user.id) return ['APPLICATION'];
  if (user.role === 'ADMIN') {
    if (await tx.caseDelegation.count({ where: activeGrant(item.id, 'REVIEWER', user.id) })) {
      return ['APPLICATION', 'HANDOVER', 'TEAM_MILESTONE'];
    }
    if (item.kind === 'RECOVERY' && item.ownerId === user.id) return ['TEAM_MILESTONE'];
    if (await hasCustody(tx, item, user)) return ['HANDOVER'];
  }
  if (user.role === 'RESPONDER' && user.rescueTeamId && item.kind === 'RECOVERY' && item.incidentId &&
      await tx.rescueAssignment.count({ where: { rescueTeamId: user.rescueTeamId, incidentId: item.incidentId,
        status: { in: ['ASSIGNED', 'DISPATCHED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'] } } })) return ['TEAM_MILESTONE'];
  throw new ForbiddenError('Document access requires ownership or an active assignment. Check grant expiry or revocation.');
}

export function caseCustodyRouter(db: () => PrismaClient) {
  const router = Router({ mergeParams: true });
  async function run<T>(req: Request, operation: (tx: Tx, item: ReliefExerciseCase, user: AuthUser) => Promise<T>) {
    const id = parse(uuid, req.params.id);
    const user = req.user!;
    try {
      return await db().$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM relief_exercise_cases WHERE id = ${id} FOR UPDATE`;
        const item = await tx.reliefExerciseCase.findUnique({ where: { id } });
        if (!item) throw new NotFoundError();
        return operation(tx, item, user);
      });
    } catch (error) {
      if (error instanceof AppError && [403, 404].includes(error.statusCode) &&
          await db().reliefExerciseCase.count({ where: { id } })) await audit(db(), id, user.id, 'ACCESS_DENIED');
      throw error;
    }
  }

  router.get('/grants', authorize('ADMIN'), async (req, res) => {
    const data = await run(req, async (tx, item, user) => {
      await audit(tx, item.id, user.id, 'INSPECT_GRANTS');
      const grants = await tx.caseDelegation.findMany({ where: { caseId: item.id }, orderBy: { createdAt: 'desc' } });
      for (const grant of grants.filter(g => g.expiresAt <= new Date() && (!g.revokedAt || g.revokedAt >= g.expiresAt))) {
        const recorded = await tx.caseCustodyEvent.count({ where: { caseId: item.id, resourceId: grant.id, action: 'EXPIRY_OBSERVED' } });
        if (!recorded) await audit(tx, item.id, user.id, 'EXPIRY_OBSERVED', grant.id);
      }
      return { grants, history: await tx.caseCustodyEvent.findMany({ where: { caseId: item.id }, orderBy: { createdAt: 'desc' } }) };
    });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  router.post('/grants', authorize('ADMIN'), async (req, res) => {
    const input = parse(assign, req.body);
    const data = await run(req, async (tx, item, user) => {
      const expiresAt = new Date(input.expiresAt);
      if (expiresAt <= new Date()) throw new ValidationError('Choose a future expiry.');
      const subject = await tx.user.findUnique({ where: { id: input.subjectId }, select: { isActive: true, role: true } });
      if (!subject?.isActive || subject.role !== 'ADMIN' || input.subjectId === user.id || input.subjectId === item.ownerId) {
        throw new ForbiddenError('Assign another active exercise Admin independent of the submission.');
      }
      if (input.duty === 'CUSTODIAN') {
        const stock = input.stockId && await tx.reliefExerciseStock.findFirst({ where: {
          id: input.stockId, ownerId: user.id, area: item.area, category: item.category ?? '', unit: item.unit ?? ''
        } });
        if (!stock || item.kind !== 'RELIEF' || (item.stockId && item.stockId !== stock.id)) throw new ForbiddenError('A matching stock owner must delegate custody.');
      } else if (input.stockId) throw new ValidationError('Stock belongs only to a custody grant.');
      if (input.duty === 'REVIEWER' && await tx.reliefExerciseEvent.count({ where: { caseId: item.id,
        actorId: input.subjectId, action: { in: ['RESERVE', 'HANDOVER', 'RECONCILE', ...(item.status === 'APPEAL_PENDING' ? ['REJECT_APPLICATION'] : [])] }
      } })) throw new ForbiddenError('A prior case action conflicts with this review.');
      if (await tx.caseDelegation.count({ where: activeGrant(item.id, input.duty) })) throw new ConflictError('Revoke the active assignment first.');
      if (await tx.caseDelegation.count({ where: { caseId: item.id, subjectId: input.subjectId, duty: { not: input.duty } } })) {
        throw new ForbiddenError('The reviewer and custodian must be independent.');
      }
      const grant = await tx.caseDelegation.create({ data: { ...input, caseId: item.id, grantorId: user.id, expiresAt } });
      await audit(tx, item.id, user.id, 'ASSIGN_' + input.duty, grant.id);
      return grant;
    });
    res.status(201).json({ success: true, data, requestId: res.locals.requestId });
  });
  router.post('/grants/:grantId/revoke', authorize('ADMIN'), async (req, res) => {
    const grantId = parse(uuid, req.params.grantId);
    const data = await run(req, async (tx, item, user) => {
      const result = await tx.caseDelegation.updateMany({ where: { id: grantId, caseId: item.id, grantorId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      if (!result.count) throw new ForbiddenError('Only the delegating Admin can revoke this grant.');
      await audit(tx, item.id, user.id, 'REVOKE', grantId);
      return { revoked: true };
    });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  router.get('/documents', async (req, res) => {
    const data = await run(req, async (tx, item, user) => {
      const allowed = await categories(tx, item, user);
      await audit(tx, item.id, user.id, 'LIST_DOCUMENTS');
      return { items: await tx.caseDocument.findMany({ where: { caseId: item.id, category: { in: allowed } }, select: meta,
        orderBy: [{ category: 'asc' }, { version: 'desc' }] }) };
    });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  router.post('/documents', async (req, res) => {
    const input = parse(upload, req.body);
    const data = await run(req, async (tx, item, user) => {
      const allowed = await categories(tx, item, user);
      const canWrite = input.category === 'APPLICATION' ? item.ownerId === user.id && ['SUBMITTED','EVIDENCE_REQUESTED','REJECTED'].includes(item.status)
        : input.category === 'TEAM_MILESTONE' ? item.ownerId === user.id && ['SUBMITTED','IN_PROGRESS'].includes(item.status)
        : ['ALLOCATED','NEED_APPROVED'].includes(item.status) && await hasCustody(tx, item, user);
      if (!allowed.includes(input.category) || !canWrite) throw new ForbiddenError('Document submission is unavailable for this assignment or case state.');
      const previous = await tx.caseDocument.findFirst({ where: { caseId: item.id, category: input.category }, orderBy: { version: 'desc' }, select: meta });
      if ((previous?.version ?? 0) !== input.previousVersion) throw new ConflictError('Refresh document versions before submitting.');
      const version = input.previousVersion + 1;
      const id = randomUUID();
      const envelope = sealEvidence(input.content, [item.id, id, input.category, version, user.id].join('/'));
      const doc = await tx.caseDocument.create({ data: { caseId: item.id, id, category: input.category, version, uploaderId: user.id,
        envelope, digest: createHash('sha256').update(input.content).digest('hex') }, select: meta });
      await audit(tx, item.id, user.id, previous ? 'APPEND_VERSION' : 'UPLOAD', id);
      return doc;
    });
    res.status(201).json({ success: true, data, requestId: res.locals.requestId });
  });
  router.get('/documents/:documentId', async (req, res) => {
    const id = parse(uuid, req.params.documentId);
    const data = await run(req, async (tx, item, user) => {
      const allowed = await categories(tx, item, user);
      const doc = await tx.caseDocument.findFirst({ where: { id, caseId: item.id, category: { in: allowed } } });
      if (!doc) throw new NotFoundError('Document unavailable.');
      const content = openEvidence(doc.envelope, [item.id, id, doc.category, doc.version, doc.uploaderId].join('/'));
      if (createHash('sha256').update(content).digest('hex') !== doc.digest) {
        throw new ServiceUnavailableError('Document integrity could not be verified.');
      }
      await audit(tx, item.id, user.id, 'RETRIEVE', id);
      return { id, version: doc.version, mediaType: 'text/plain', content };
    });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  return router;
}

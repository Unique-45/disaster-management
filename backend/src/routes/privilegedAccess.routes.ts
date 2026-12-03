import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { accessChangeInput, changePrivileged, delegationInput, enrollmentInput,
  enrollPrivileged, provisionPrivileged } from '../services/privilegedAccess.service.js';
import { privilegedKey, privilegedMfaRequired } from '../services/privilegedFactor.js';
import { jurisdictionScope, lockStaffGrant } from '../services/jurisdiction.service.js';
import { NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const historyQuery = z.object({
  days: z.enum(['7', '30', '90']).default('30'),
  after: z.string().uuid().optional()
}).strict();

function parse<T extends z.ZodTypeAny>(schema: T, body: unknown): z.output<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ValidationError('Check the privileged access fields.');
  return parsed.data;
}

export function privilegedAccessRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();
  router.use((_req, _res, next) => {
    if (!privilegedMfaRequired()) return next(new ServiceUnavailableError('Privileged access management is unavailable.'));
    privilegedKey();
    next();
  });
  router.post('/enroll', async (req, res) => {
    await enrollPrivileged(db(), parse(enrollmentInput, req.body));
    res.json({ success: true, data: { enrolled: true } });
  });

  router.use(optionalAuthenticate, requireAuth, authorize('ADMIN'));
  router.get('/', async (req, res) => {
    const user = req.user!;
    const scope = await jurisdictionScope(db(), user, 'ASSIGN', false);
    const accounts = await db().privilegedAccess.findMany({
      where: { ...scope, user: { role: { in: ['OPERATOR', 'RESPONDER'] } } },
      select: { userId: true, jurisdictionKey: true, validUntil: true, suspendedAt: true, invitationExpires: true,
        user: { select: { displayName: true, role: true, isActive: true } } },
      orderBy: { userId: 'asc' }, take: 101
    });
    res.json({ success: true, data: { items: accounts.slice(0, 100), truncated: accounts.length > 100 } });
  });
  router.get('/:id/activity', async (req, res) => {
    const userId = parse(z.string().uuid(), req.params.id);
    const { days, after } = parse(historyQuery, req.query);
    const user = req.user!;
    const data = await db().$transaction(async tx => {
      const [current] = await tx.$queryRaw<{ jurisdictionKey: string | null }[]>`
        SELECT p.jurisdictionKey FROM privileged_access p JOIN users u ON u.id = p.userId
        WHERE p.userId = ${userId} AND u.role IN ('OPERATOR', 'RESPONDER') FOR SHARE
      `;
      if (!current?.jurisdictionKey) throw new NotFoundError();
      const jurisdictionKey = current.jurisdictionKey;
      await lockStaffGrant(tx, user, jurisdictionKey, 'READ', false);
      await lockStaffGrant(tx, user, jurisdictionKey, 'ASSIGN', false);
      const where = { userId, jurisdictionKey, action: { not: 'HISTORY_VIEWED' },
        occurredAt: { gte: new Date(Date.now() - Number(days) * 86400000) } };
      const cursor = after ? await tx.privilegedAccessEvent.findFirst({
        where: { ...where, id: after }, select: { id: true, occurredAt: true }
      }) : null;
      if (after && !cursor) throw new NotFoundError();
      const rows = await tx.privilegedAccessEvent.findMany({
        where: cursor ? { ...where, OR: [
          { occurredAt: { lt: cursor.occurredAt } },
          { occurredAt: cursor.occurredAt, id: { lt: cursor.id } }
        ] } : where, orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }], take: 26,
        select: { id: true, occurredAt: true, action: true }
      });
      const items = rows.slice(0, 25);
      await tx.privilegedAccessEvent.create({ data: { userId, jurisdictionKey, actor: user.id, action: 'HISTORY_VIEWED' } });
      return { items, nextCursor: rows.length > 25 ? items.at(-1)?.id : null };
    });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  router.post('/', async (req, res) => {
    const record = await provisionPrivileged(db(), parse(delegationInput, req.body), req.user!);
    res.status(201).json({ success: true, data: record });
  });
  router.patch('/:id', async (req, res) => {
    await changePrivileged(db(), parse(z.string().uuid(), req.params.id),
      parse(accessChangeInput, req.body), req.user!);
    res.json({ success: true, data: { updated: true } });
  });
  return router;
}

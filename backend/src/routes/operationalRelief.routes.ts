import { createHash } from 'node:crypto';
import { Prisma, type OperationalReliefRecord, type PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { communicationEnabled, queueNotice } from '../services/communication.service.js';
import { activeGrant, jurisdictionScope, lockStaffGrant, staffRole } from '../services/jurisdiction.service.js';
import { parseCase } from '../services/operationalCaseInputs.js';
import type { AuthUser } from '../types/auth.types.js';
import { ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const id = z.string().uuid();
const key = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const evidence = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]{2,95}$/);
const units = { FOOD: 'PACKAGE', DRINKING_WATER: 'LITRE', SHELTER: 'PLACE', ESSENTIAL_SUPPLIES: 'KIT' } as const;
const category = z.enum(['FOOD', 'DRINKING_WATER', 'SHELTER', 'ESSENTIAL_SUPPLIES']);
const quantity = z.number().int().positive().max(10000);
const createFields = z.object({ requestId: id, jurisdiction: key });
const needInput = createFields.extend({ kind: z.literal('RELIEF'), category, quantity, declaration: z.literal(true) }).strict();
const milestoneInput = createFields.extend({ kind: z.enum(['RECOVERY', 'REHABILITATION']), incidentId: id,
  title: z.string().trim().min(3).max(100), dueAt: z.string().datetime({ offset: true }), evidence }).strict();
const stockInput = createFields.extend({ category, quantity, source: z.string().trim().min(3).max(100), evidence }).strict();
const adjustmentInput = z.object({
  requestId: id, revision: z.number().int().positive(), delta: z.number().int().min(-10000).max(10000).refine(n => n !== 0),
  evidence
}).strict();

const transitions = {
  APPROVE_NEED: { from: ['SUBMITTED'], to: 'NEED_APPROVED', duty: 'REVIEW', relief: true },
  REJECT_NEED: { from: ['SUBMITTED'], to: 'REJECTED', duty: 'REVIEW', relief: true },
  ALLOCATE: { from: ['NEED_APPROVED'], to: 'ALLOCATED', duty: 'ASSIGN', relief: true },
  DISPATCH: { from: ['ALLOCATED'], to: 'DELIVERY_IN_PROGRESS', duty: 'ASSIGN', relief: true },
  RECORD_HANDOVER: { from: ['DELIVERY_IN_PROGRESS'], to: 'HANDOVER_RECORDED', duty: 'ASSIGN', relief: true },
  CONFIRM_RECEIPT: { from: ['HANDOVER_RECORDED'], to: 'RECEIPT_CONFIRMED', duty: 'OWNER', relief: true },
  DISPUTE_RECEIPT: { from: ['HANDOVER_RECORDED'], to: 'RECEIPT_DISPUTED', duty: 'OWNER', relief: true },
  RECONCILE: { from: ['RECEIPT_CONFIRMED'], to: 'RECONCILED', duty: 'REVIEW', relief: true },
  CLOSE_DISPUTE: { from: ['RECEIPT_DISPUTED'], to: 'CLOSED_UNCONFIRMED', duty: 'REVIEW', relief: true },
  CANCEL_ALLOCATION: { from: ['ALLOCATED'], to: 'NEED_APPROVED', duty: 'ASSIGN', relief: true },
  WITHDRAW_NEED: { from: ['SUBMITTED', 'NEED_APPROVED'], to: 'WITHDRAWN', duty: 'OWNER', relief: true },
  START_MILESTONE: { from: ['SUBMITTED'], to: 'IN_PROGRESS', duty: 'LEAD', relief: false },
  SUBMIT_MILESTONE: { from: ['IN_PROGRESS'], to: 'CLOSURE_REVIEW', duty: 'LEAD', relief: false },
  RETURN_MILESTONE: { from: ['CLOSURE_REVIEW'], to: 'IN_PROGRESS', duty: 'REVIEW', relief: false },
  CLOSE_MILESTONE: { from: ['CLOSURE_REVIEW'], to: 'CLOSED', duty: 'REVIEW', relief: false }
} as const;
type ReliefAction = keyof typeof transitions;
const actionInput = z.object({
  requestId: id, revision: z.number().int().positive(), action: z.enum(Object.keys(transitions) as [ReliefAction, ...ReliefAction[]]),
  evidence, stockId: id.optional()
}).strict();
const listQuery = z.object({ cursor: id.optional(), jurisdiction: key.optional() }).strict();
const config = z.object({ version: z.string().regex(/^[A-Za-z0-9._-]{1,64}$/),
  jurisdictions: z.array(key).nonempty().max(100).refine(keys => new Set(keys).size === keys.length) }).strict();
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
type Tx = Prisma.TransactionClient;
type Database = PrismaClient | Tx;

function reliefPolicy() {
  let policy: unknown;
  try { policy = JSON.parse(process.env.RESQ_RELIEF_POLICY ?? 'null'); } catch { /* invalid deployment policy */ }
  const parsed = config.safeParse(policy);
  if (!parsed.success || !communicationEnabled()) throw new ServiceUnavailableError('Operational relief is unavailable.');
  return parsed.data;
}

function readable(db: Database, user: AuthUser) {
  return user.role === 'CITIZEN' ? Promise.resolve<Prisma.OperationalReliefRecordWhereInput>({
    OR: [{ ownerId: user.id }, { incident: { reporterId: user.id } }]
  }) : jurisdictionScope(db, user, 'READ', false);
}

export async function canOpenReliefNotice(db: PrismaClient, citizenId: string, recordId: string) {
  reliefPolicy();
  return Boolean(await db.operationalReliefRecord.count({ where: { id: recordId, kind: 'RELIEF', ownerId: citizenId } }));
}

function canPerform(record: OperationalReliefRecord, user: AuthUser, action: ReliefAction) {
  const rule = transitions[action];
  if (rule.relief !== (record.kind === 'RELIEF') || !(rule.from as readonly string[]).includes(record.status)) return false;
  if (rule.duty === 'OWNER') return user.role === 'CITIZEN' && record.ownerId === user.id;
  if (!staffRole(user)) return false;
  if (rule.duty === 'LEAD') return record.ownerId === user.id;
  if (!rule.relief && rule.duty === 'REVIEW') return record.ownerId !== user.id;
  if (['ALLOCATE', 'RECORD_HANDOVER'].includes(action)) return record.approvedBy !== user.id;
  return true;
}

function recordView(record: OperationalReliefRecord, user: AuthUser, permissions?: string[]) {
  const { intakeDigest, activeNeedKey, ownerId, approvedBy, ...view } = record;
  return {
    ...view, ...(staffRole(user) && { ownerId }),
    actions: (Object.keys(transitions) as ReliefAction[]).filter(action => {
      const { duty } = transitions[action];
      return canPerform(record, user, action) && (!permissions || permissions.includes(duty === 'LEAD' ? 'ASSIGN' : duty));
    })
  };
}

function stockView(record: { available: number; intakeDigest: string } & Record<string, unknown>) {
  const { intakeDigest, ...view } = record;
  return { ...view, availability: record.available > 0 ? 'AVAILABLE' : 'UNAVAILABLE' };
}

async function lockedStock(tx: Tx, stockId: string) {
  await tx.$queryRaw`SELECT id FROM operational_relief_stock WHERE id = ${stockId} FOR UPDATE`;
  const stock = await tx.operationalReliefStock.findUnique({ where: { id: stockId } });
  if (!stock) throw new NotFoundError();
  return stock;
}

async function changeStock(tx: Tx, stock: Awaited<ReturnType<typeof lockedStock>>, delta: number, requestId: string, actorId: string, reason: string) {
  if (stock.available + delta < 0 || stock.available + delta > 1_000_000) {
    throw new ConflictError('The requested adjustment would exceed available or supported stock.');
  }
  return tx.operationalReliefStock.update({ where: { id: stock.id },
    data: { available: { increment: delta }, revision: { increment: 1 },
      events: { create: { actorId, delta, requestId, reason, revision: stock.revision + 1 } } } });
}

function duplicate(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new ConflictError('A matching request, active need or evidence revision already exists.');
  }
  throw error;
}

export function operationalReliefRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();
  const staff = authorize('ADMIN', 'OPERATOR');
  router.use(optionalAuthenticate, requireAuth, authorize('CITIZEN', 'ADMIN', 'OPERATOR'));
  router.get('/policy', async (req, res) => {
    const policy = reliefPolicy();
    const scope = await jurisdictionScope(db(), req.user, 'READ', false);
    const jurisdictions = req.user!.role === 'CITIZEN' ? policy.jurisdictions
      : policy.jurisdictions.filter(key => scope.jurisdictionKey?.in.includes(key));
    res.json({ success: true, data: { version: policy.version, jurisdictions, units } });
  });
  router.get('/stock', staff, async (req, res) => {
    reliefPolicy();
    const jurisdiction = parseCase(key, req.query.jurisdiction);
    const items = await db().$transaction(async tx => {
      await lockStaffGrant(tx, req.user!, jurisdiction, 'READ', false);
      return tx.operationalReliefStock.findMany({
        where: { jurisdictionKey: jurisdiction }, take: 50, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }]
      });
    });
    res.json({ success: true, data: { items: items.map(stockView) } });
  });
  router.post('/stock', staff, async (req, res) => {
    const policy = reliefPolicy();
    const input = parseCase(stockInput, req.body);
    const { requestId, jurisdiction, category, quantity, source, evidence } = input;
    const user = req.user!;
    if (!policy.jurisdictions.includes(jurisdiction)) throw new NotFoundError();
    const intakeDigest = hash(input);
    const data = await db().$transaction(async tx => {
      await lockStaffGrant(tx, user, jurisdiction, 'ASSIGN', false);
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
      const previous = await tx.operationalReliefStock.findUnique({ where: { id: requestId } });
      if (previous) {
        if (previous.ownerId !== user.id || previous.intakeDigest !== intakeDigest) throw new ConflictError('The stock request ID already exists.');
        return previous;
      }
      return tx.operationalReliefStock.create({ data: {
        id: requestId, jurisdictionKey: jurisdiction, category, unit: units[category], source,
        ownerId: user.id, policyVersion: policy.version, intakeDigest, available: quantity,
        events: { create: { requestId, actorId: user.id, delta: quantity, reason: evidence, revision: 1 } }
      } });
    }).catch(duplicate);
    res.json({ success: true, data: stockView(data) });
  });
  router.get('/stock/:id', staff, async (req, res) => {
    reliefPolicy();
    const stockId = parseCase(id, req.params.id);
    const data = await db().$transaction(async tx => {
      const stock = await tx.operationalReliefStock.findUnique({ where: { id: stockId } });
      if (!stock) throw new NotFoundError();
      await lockStaffGrant(tx, req.user!, stock.jurisdictionKey, 'READ', false);
      const events = await tx.operationalStockEvent.findMany({
        where: { stockId }, take: 75, orderBy: { revision: 'desc' },
        select: { actorId: true, delta: true, reason: true, revision: true, createdAt: true }
      });
      return { ...stockView(stock), events };
    });
    res.json({ success: true, data });
  });
  router.post('/stock/:id/actions', staff, async (req, res) => {
    reliefPolicy();
    const stockId = parseCase(id, req.params.id);
    const input = parseCase(adjustmentInput, req.body);
    const data = await db().$transaction(async tx => {
      const stock = await lockedStock(tx, stockId);
      await lockStaffGrant(tx, req.user!, stock.jurisdictionKey, 'ASSIGN', false);
      if (stock.ownerId !== req.user!.id) throw new ForbiddenError('Only the responsible stock owner may reconcile inventory.');
      const old = await tx.operationalStockEvent.findUnique({ where: { stockId_requestId: { stockId, requestId: input.requestId } } });
      if (old) {
        if (old.revision !== input.revision + 1 || old.delta !== input.delta || old.reason !== input.evidence ||
            old.actorId !== req.user!.id) throw new ConflictError('The inventory request ID already exists.');
        return stock;
      }
      if (stock.revision !== input.revision) throw new ConflictError('Refresh current stock before reconciling.');
      return changeStock(tx, stock, input.delta, input.requestId, req.user!.id, input.evidence);
    }).catch(duplicate);
    res.json({ success: true, data: stockView(data) });
  });
  router.get('/', async (req, res) => {
    reliefPolicy();
    const { cursor, jurisdiction } = parseCase(listQuery, req.query);
    const user = req.user!;
    const where = { AND: [await readable(db(), user), ...(jurisdiction ? [{ jurisdictionKey: jurisdiction }] : [])] };
    if (cursor && !await db().operationalReliefRecord.count({ where: { AND: [where, { id: cursor }] } })) throw new NotFoundError();
    const rows = await db().operationalReliefRecord.findMany({
      where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 26,
      ...(cursor && { cursor: { id: cursor }, skip: 1 })
    });
    const items = rows.slice(0, 25).map(row => recordView(row, user));
    res.json({ success: true, data: { items, nextCursor: rows.length > 25 ? items.at(-1)?.id : null } });
  });
  router.get('/:id', async (req, res) => {
    reliefPolicy();
    const recordId = parseCase(id, req.params.id);
    const user = req.user!;
    const data = await db().$transaction(async tx => {
      const record = await tx.operationalReliefRecord.findFirst({ where: { AND: [{ id: recordId }, await readable(tx, user)] } });
      if (!record) throw new NotFoundError();
      if (staffRole(user)) await lockStaffGrant(tx, user, record.jurisdictionKey, 'READ', false);
      const privileged = Boolean(staffRole(user));
      const events = await tx.operationalReliefEvent.findMany({
        where: { recordId }, orderBy: { revision: 'desc' }, take: 75,
        select: { revision: true, action: true, status: true, evidence: privileged, actorId: privileged, createdAt: true }
      });
      const role = staffRole(user);
      const permissions = role ? await tx.staffJurisdictionGrant.findMany({
        where: { userId: user.id, role, jurisdictionKey: record.jurisdictionKey, ...activeGrant(new Date()) },
        select: { permission: true }
      }) : undefined;
      return { ...recordView(record, user, permissions?.map(grant => grant.permission)), events };
    });
    res.json({ success: true, data });
  });
  router.post('/', async (req, res) => {
    const policy = reliefPolicy();
    const input = req.body?.kind === 'RELIEF' ? parseCase(needInput, req.body) : parseCase(milestoneInput, req.body);
    const user = req.user!;
    if ((input.kind === 'RELIEF') !== (user.role === 'CITIZEN')) throw new ForbiddenError();
    const { requestId, jurisdiction, kind } = input;
    if (!policy.jurisdictions.includes(jurisdiction)) throw new NotFoundError();
    const digest = hash(input);
    const result = await db().$transaction(async tx => {
      if (input.kind !== 'RELIEF') await lockStaffGrant(tx, user, jurisdiction, 'ASSIGN', false);
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
      const old = await tx.operationalReliefRecord.findUnique({ where: { id: requestId } });
      if (old) {
        if (old.ownerId !== user.id || old.intakeDigest !== digest) throw new ConflictError('The intake request ID already exists.');
        return { record: old, created: false };
      }
      if (input.kind !== 'RELIEF') {
        if (new Date(input.dueAt) <= new Date()) throw new ValidationError('A milestone needs a future target date.');
        if (!await tx.incidentReport.count({ where: { id: input.incidentId, jurisdictionKey: jurisdiction,
          verificationStatus: 'VERIFIED' } })) throw new NotFoundError('A verified incident in this jurisdiction is required.');
      }
      const fields = input.kind === 'RELIEF' ? {
        category: input.category, quantity: input.quantity, unit: units[input.category],
        activeNeedKey: hash([user.id, jurisdiction, input.category])
      } : { incidentId: input.incidentId, title: input.title, dueAt: new Date(input.dueAt) };
      const record = await tx.operationalReliefRecord.create({ data: {
        id: requestId, kind, jurisdictionKey: jurisdiction, ownerId: user.id, policyVersion: policy.version, intakeDigest: digest, ...fields,
        history: { create: { requestId, actorId: user.id, action: 'SUBMIT', status: 'SUBMITTED', revision: 1,
          evidence: input.kind === 'RELIEF' ? 'beneficiary-declaration' : input.evidence, digest } }
      } });
      return { record, created: true };
    }).catch(duplicate);
    res.status(result.created ? 201 : 200).json({ success: true, data: recordView(result.record, user) });
  });
  router.post('/:id/actions', async (req, res) => {
    reliefPolicy();
    const recordId = parseCase(id, req.params.id);
    const input = parseCase(actionInput, req.body);
    const user = req.user!;
    const rule = transitions[input.action];
    if ((input.action === 'ALLOCATE') !== !!input.stockId) throw new ValidationError('Select stock only for an allocation.');
    const digest = hash(input);
    const data = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM operational_relief_records WHERE id = ${recordId} FOR UPDATE`;
      const record = await tx.operationalReliefRecord.findUnique({ where: { id: recordId } });
      if (!record || (user.role === 'CITIZEN' && record.ownerId !== user.id)) throw new NotFoundError();
      if (staffRole(user)) {
        await lockStaffGrant(tx, user, record.jurisdictionKey, 'READ', false);
        if (rule.duty !== 'OWNER') await lockStaffGrant(tx, user, record.jurisdictionKey, rule.duty === 'LEAD' ? 'ASSIGN' : rule.duty, false);
      }
      const old = await tx.operationalReliefEvent.findUnique({ where: { recordId_requestId: { recordId, requestId: input.requestId } } });
      if (old) {
        if (old.digest !== digest || old.actorId !== user.id) throw new ConflictError('The action request ID already exists.');
        return recordView(record, user);
      }
      if (record.revision !== input.revision) throw new ConflictError('Refresh the record before trying another action.');
      if (!canPerform(record, user, input.action)) throw new ForbiddenError('This action is unavailable for your role or the current state.');
      const update: Prisma.OperationalReliefRecordUncheckedUpdateInput = { status: rule.to, revision: { increment: 1 } };
      if (input.action === 'APPROVE_NEED') update.approvedBy = user.id;
      if (input.action === 'ALLOCATE' || input.action === 'CANCEL_ALLOCATION') {
        const stocking = input.action === 'ALLOCATE';
        const stock = await lockedStock(tx, (stocking ? input.stockId : record.stockId)!);
        if (stock.jurisdictionKey !== record.jurisdictionKey || stock.category !== record.category || stock.unit !== record.unit) throw new NotFoundError();
        await changeStock(tx, stock, record.quantity! * (stocking ? -1 : 1), input.requestId, user.id, input.evidence);
        update.stockId = stocking ? stock.id : null;
      }
      if (['REJECTED', 'WITHDRAWN', 'RECONCILED', 'CLOSED_UNCONFIRMED'].includes(rule.to)) update.activeNeedKey = null;
      await tx.operationalReliefEvent.create({ data: { recordId, requestId: input.requestId, actorId: user.id, action: input.action,
        status: rule.to, evidence: input.evidence, revision: record.revision + 1, digest } });
      const saved = await tx.operationalReliefRecord.update({ where: { id: recordId }, data: update });
      if (record.kind === 'RELIEF' && staffRole(user)) await queueNotice(tx, recordId + '/' + saved.revision, 'RELIEF_STATUS_UPDATED',
        { owner: record.ownerId, destination: { kind: 'RELIEF', id: recordId } });
      return recordView(saved, user);
    // Another case may have committed a stock reservation while this one waited on the stock lock.
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }).catch(duplicate);
    res.json({ success: true, data });
  });
  return router;
}

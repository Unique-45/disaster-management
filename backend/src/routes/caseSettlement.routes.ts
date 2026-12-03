import { createHmac, timingSafeEqual } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { queueNotice } from '../services/communication.service.js';
import { caseDigest, operationalCasePolicy } from '../services/operationalCasePolicy.js';
import { ConflictError, ServiceUnavailableError, UnauthorizedError } from '../utils/errors.js';

const sourceId = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/);
const configSchema = z.object({
  source: sourceId,
  jurisdictions: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/)).min(1).max(100)
}).strict();
const eventSchema = z.object({
  source: sourceId,
  eventId: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/),
  settlementReference: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/),
  policyVersion: z.string().regex(/^[A-Za-z0-9._-]{1,64}$/),
  disbursementReference: z.string().trim().min(1).max(160),
  amountMinor: z.number().int().positive().max(2_000_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/),
  settledAt: z.string().datetime({ offset: true })
}).strict();

// This endpoint receives an attestation from the configured payment authority.
// Citizen and staff session tokens are not payment source credentials.
export function caseSettlementRouter(prisma?: PrismaClient) {
  const router = Router();
  router.post('/', async (req, res) => {
    let configuration: unknown;
    try { configuration = JSON.parse(process.env.RESQ_CASE_SETTLEMENT_SOURCE ?? 'null'); }
    catch { /* malformed deployment configuration stays disabled */ }
    const config = configSchema.safeParse(configuration);
    const key = process.env.RESQ_CASE_SETTLEMENT_KEY ?? '';
    if (!config.success || !/^[a-f0-9]{64}$/i.test(key) ||
        key.toLowerCase() === process.env.RESQ_CASE_EVIDENCE_KEY?.toLowerCase()) {
      throw new ServiceUnavailableError('Settlement feed is unavailable.');
    }
    const sentAt = req.get('X-ResQ-Settlement-Time') ?? '';
    const signature = req.get('X-ResQ-Settlement-Signature') ?? '';
    const now = Date.now();
    if (!/^\d{13}$/.test(sentAt) || Math.abs(now - Number(sentAt)) > 300_000 || !/^[a-f0-9]{64}$/i.test(signature)) {
      throw new UnauthorizedError();
    }
    const parsed = eventSchema.safeParse(req.body);
    if (!parsed.success) throw new UnauthorizedError();
    const event = parsed.data;
    const canonical = [event.source, event.eventId, event.settlementReference, event.policyVersion,
      event.disbursementReference, event.amountMinor, event.currency, event.settledAt];
    const expected = createHmac('sha256', Buffer.from(key, 'hex'))
      .update(JSON.stringify(['resq-case-settlement-v1', sentAt, canonical])).digest();
    if (event.source !== config.data.source || !timingSafeEqual(expected, Buffer.from(signature, 'hex'))) {
      throw new UnauthorizedError();
    }
    operationalCasePolicy();
    const digest = caseDigest(canonical);
    const disbursement = caseDigest([event.policyVersion, event.disbursementReference.toLowerCase()]);
    const settledAt = new Date(event.settledAt);
    if (!Number.isFinite(settledAt.getTime()) || settledAt.getTime() > now) {
      throw new ConflictError('Settlement evidence does not match a pending disbursement.');
    }

    const db = prisma ?? getPrismaClient();
    try {
      const receipt = await db.$transaction(async tx => {
        const [match] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM operational_cases WHERE disbursementKey = ${disbursement} FOR UPDATE
        `;
        const item = match && await tx.operationalCase.findUniqueOrThrow({ where: { id: match.id } });
        if (!item || item.kind !== 'COMPENSATION' || !config.data.jurisdictions.includes(item.jurisdictionKey) ||
            item.approvedMinor !== event.amountMinor || item.currency !== event.currency || item.policyVersion !== event.policyVersion) {
          throw new ConflictError('Settlement evidence does not match a pending disbursement.');
        }
        const previous = await tx.operationalCaseSettlement.findUnique({ where: { caseId: item.id } });
        if (previous?.digest === digest) return { duplicate: true, eventId: previous.eventId };
        const processing = await tx.operationalCaseChange.findFirst({
          where: { caseId: item.id, action: 'START_DISBURSEMENT' }, select: { createdAt: true }
        });
        if (previous || item.status !== 'PAYMENT_PROCESSING' || !processing || settledAt < processing.createdAt) {
          throw new ConflictError('Settlement evidence does not match a pending disbursement.');
        }
        await tx.operationalCaseSettlement.create({ data: {
          caseId: item.id, source: event.source, eventId: event.eventId, reference: event.settlementReference,
          digest, amountMinor: event.amountMinor, currency: event.currency, settledAt
        } });
        await tx.operationalCase.update({ where: { id: item.id }, data: { status: 'PAID', revision: { increment: 1 } } });
        await queueNotice(tx, item.id, 'PRIVATE_CASE_PAYMENT_SETTLED', {
          owner: item.ownerId, destination: { kind: 'CASE', id: item.id }
        });
        return { duplicate: false, eventId: event.eventId };
      });
      res.status(receipt.duplicate ? 200 : 201).json({ success: true, data: receipt });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError('Settlement evidence was previously recorded.');
      }
      throw error;
    }
  });
  return router;
}

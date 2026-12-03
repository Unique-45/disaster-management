import { communityDeployment, communityRecordScope, lockGroundReviewer } from './communityDeployment.js';
import { activeGrant } from './jurisdiction.service.js';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { communicationEnabled, localExercise, queueNotice } from './communication.service.js';
import { ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError } from '../utils/errors.js';

type Tx = Prisma.TransactionClient;
const text = z.string().trim().min(5).max(500);
const delegate = z.array(z.string().uuid()).min(1).max(50);
const rules = z.object({
  points: z.number().int().positive().max(2147483647),
  appealSeconds: z.number().int().positive().max(2147483647),
  balanceRule: z.literal('DECLINE_IN_FULL'),
  approvalRef: z.string().trim().min(1).max(191),
  termsRef: z.string().trim().min(1).max(191),
  reconciliationRef: z.string().trim().min(1).max(191).optional(),
  appealRef: z.string().trim().min(1).max(191).optional(),
  factFinders: delegate.optional(),
  authorizers: delegate,
  appealReviewers: delegate
}).strict();

export const penaltyDecision = z.discriminatedUnion('action', [
  z.object({ action: z.literal('PROPOSE'), revision: z.number().int().positive(), deliberateMisuse: z.literal(true),
    reason: text, noticeReason: text }).strict(),
  z.object({ action: z.literal('ACKNOWLEDGE_NOTICE') }).strict(),
  z.object({ action: z.literal('APPEAL'), reason: text }).strict(),
  z.object({ action: z.literal('UPHOLD'), reason: text }).strict(),
  z.object({ action: z.literal('OVERTURN'), reason: text }).strict(),
  z.object({ action: z.literal('POST'), reason: text }).strict(),
  z.object({ action: z.literal('CORRECT'), reason: text }).strict()
]);
type Decision = z.infer<typeof penaltyDecision>;

async function policyAt(tx: Tx, now: Date) {
  const policy = await tx.groundPenaltyPolicy.findFirst({
    where: { jurisdictionKey: communityDeployment()?.jurisdictionKey ?? null, effectiveAt: { lte: now } }, orderBy: [{ effectiveAt: 'desc' }, { id: 'desc' }]
  });
  const parsed = rules.safeParse(policy?.rules);
  const active = (localExercise() ? process.env.RESQ_GROUND_PENALTY_EXERCISE === 'true' : !!communityDeployment()) && policy?.active;
  return { policy, rule: active && parsed.success ? parsed.data : undefined };
}

export async function requireFalseFindingDelegate(tx: Tx, actorId: string) {
  if (!communityDeployment()) return;
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT UTC_TIMESTAMP(3) AS now`;
  const { rule } = await policyAt(tx, now);
  if (!rule?.factFinders?.includes(actorId)) throw new ForbiddenError('A delegated fact finder is required.');
}

export async function groundPenalty(tx: Tx, reportId: string, actorId: string, citizen: boolean, decision?: Decision) {
  if (decision) await tx.$queryRaw`SELECT id FROM ground_reports WHERE id = ${reportId} FOR UPDATE`;
  const report = await tx.groundReport.findFirst({
    where: { id: reportId, responseToId: null, ...communityRecordScope(), ...(citizen && { reporterId: actorId }) },
    select: { reporterId: true, revision: true, status: true, createdAt: true }
  });
  if (!report) throw new NotFoundError('Ground report unavailable.');
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT UTC_TIMESTAMP(3) AS now`;
  const { policy, rule } = await policyAt(tx, now);
  const existing = await tx.groundPenaltyCase.findUnique({ where: { reportId }, include: { policy: true } });
  const view = async () => {
    const record = await tx.groundPenaltyCase.findUnique({
      where: { reportId },
      select: { id: true, status: true, points: true, acknowledgedAt: true, appealDeadline: true, revision: true,
        noticeReason: true, evidenceRef: true, policy: { select: { version: true } },
        ...(!citizen && { finderId: true, authorizerId: true }),
        events: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          where: citizen ? { action: { not: 'PROPOSE' } } : {},
          select: { action: true, reason: true, createdAt: true, ...(!citizen && { actorId: true }) } },
        entries: { select: { id: true, kind: true, points: true, originalId: true, createdAt: true } }
      }
    });
    return { mode: communityDeployment() ? 'OPERATIONAL' : 'EXERCISE', policyActive: !!rule, revision: report.revision, case: record };
  };
  if (!decision) return view();

  const action = decision.action;
  const personal = action === 'ACKNOWLEDGE_NOTICE' || action === 'APPEAL';
  if (citizen !== personal || (!citizen && actorId === report.reporterId)) throw new ForbiddenError();
  if (!citizen) await lockGroundReviewer(tx, actorId);
  if (!communicationEnabled()) throw new ServiceUnavailableError('The penalty notice outbox is unavailable.');
  if (action === 'PROPOSE') {
    if (!rule || !policy || !rule.authorizers.includes(actorId)) throw new ForbiddenError('An approved penalty policy and delegated authorizer are required.');
    if (existing) {
      const original = await tx.groundPenaltyEvent.findUnique({
        where: { caseId_action: { caseId: existing.id, action: 'PROPOSE' } }
      });
      if (existing.authorizerId === actorId && existing.revision === decision.revision &&
          existing.noticeReason === decision.noticeReason && original?.reason === decision.reason) return view();
      throw new ConflictError('A penalty case already exists for this report.');
    }
    const finding = await tx.groundReportReview.findUnique({
      where: { reportId_revision: { reportId, revision: report.revision } }
    });
    if (report.revision !== decision.revision || report.status !== 'CONFIRMED_FALSE' ||
        finding?.status !== 'CONFIRMED_FALSE' || !finding.citizenReason || finding.actorId === actorId ||
        finding.actorId === report.reporterId ||
        (rule.factFinders && !rule.factFinders.includes(finding.actorId)) || report.createdAt < policy.effectiveAt) {
      throw new ConflictError('A current independent false finding and prospective policy are required.');
    }
    const submission = await tx.groundReport.findFirst({
      where: { responseToId: reportId }, orderBy: { responseToRevision: 'desc' },
      select: { id: true }
    });
    const evidence = await tx.groundAssessmentRun.findFirst({
      where: { reportId: submission?.id ?? reportId, outcome: { in: ['ASSESSED', 'PARTIAL_EVIDENCE'] },
        createdAt: { lte: finding.createdAt } },
      select: { id: true }, orderBy: { createdAt: 'desc' }
    });
    if (!evidence) throw new ConflictError('An advisory assessment for the reviewed report is required.');
    const saved = await tx.groundPenaltyCase.create({ data: {
      reportId, revision: finding.revision, reporterId: report.reporterId, finderId: finding.actorId,
      authorizerId: actorId, policyId: policy.id, points: rule.points, noticeReason: decision.noticeReason,
      evidenceRef: `Review ${finding.revision}, assessment ${evidence.id}`, status: 'NOTICE_PENDING',
      events: { create: { action, actorId, reason: decision.reason } }
    } });
    await queueNotice(tx, saved.id, 'GROUND_PENALTY_NOTICE', { owner: report.reporterId, destination: { kind: 'PENALTY', id: reportId } }, 2);
    return view();
  }

  if (!existing) throw new NotFoundError('Penalty case unavailable.');
  const caseRules = rules.parse(existing.policy.rules);
  if (!personal && action === 'POST' && (actorId !== existing.authorizerId || !caseRules.authorizers.includes(actorId))) {
    throw new ForbiddenError('The delegated authorizer must finalize the case.');
  }
  if (!personal && action !== 'POST' && (!caseRules.appealReviewers.includes(actorId) ||
      [existing.finderId, existing.authorizerId, existing.reporterId].includes(actorId))) {
    throw new ForbiddenError('A separate delegated appeal reviewer is required.');
  }
  const prior = await tx.groundPenaltyEvent.findUnique({ where: { caseId_action: { caseId: existing.id, action } } });
  if (prior) {
    if (prior.actorId !== actorId || ('reason' in decision && prior.reason !== decision.reason)) {
      throw new ConflictError('That case action already has a different receipt.');
    }
    return view();
  }

  let status: string;
  let receipt: { acknowledgedAt: Date; appealDeadline: Date } | undefined;
  switch (action) {
    case 'ACKNOWLEDGE_NOTICE':
      if (existing.status !== 'NOTICE_PENDING') throw new ConflictError('A pending notice is required.');
      receipt = { acknowledgedAt: now, appealDeadline: new Date(now.getTime() + caseRules.appealSeconds * 1000) };
      status = 'RESPONSE_OPEN';
      break;
    case 'APPEAL':
      if (existing.status !== 'RESPONSE_OPEN' || !existing.appealDeadline || existing.appealDeadline <= now) {
        throw new ConflictError('The appeal window is unavailable.');
      }
      status = 'APPEALED';
      break;
    case 'UPHOLD':
    case 'OVERTURN':
      if (existing.status !== 'APPEALED') throw new ConflictError('A pending appeal is required.');
      status = action === 'UPHOLD' ? 'UPHELD' : 'OVERTURNED';
      break;
    case 'POST':
    case 'CORRECT': {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${report.reporterId} FOR UPDATE`;
      if (action === 'POST') {
        if (!rule || policy?.id !== existing.policyId || !existing.acknowledgedAt || !existing.appealDeadline ||
            existing.appealDeadline > now || !['UPHELD', 'RESPONSE_OPEN'].includes(existing.status) ||
            report.revision !== existing.revision || report.status !== 'CONFIRMED_FALSE') {
          throw new ConflictError('A current policy, acknowledged notice and final independent disposition are required.');
        }
        const balance = await tx.communityReward.aggregate({ where: { userId: report.reporterId }, _sum: { points: true } });
        if ((balance._sum.points ?? 0) < existing.points) {
          status = 'SHORTFALL';
          break;
        }
      } else {
        if (existing.status !== 'POSTED') throw new ConflictError('A posted debit is required.');
        const upheld = await tx.groundPenaltyEvent.findUnique({
          where: { caseId_action: { caseId: existing.id, action: 'UPHOLD' } }
        });
        if (upheld?.actorId === actorId) throw new ForbiddenError('Correction requires a reviewer who did not uphold the decision.');
      }
      const correction = action === 'CORRECT';
      const original = correction ? await tx.communityReward.findUniqueOrThrow({
        where: { groundReportId_kind: { groundReportId: reportId, kind: 'PENALTY_DEBIT' } }
      }) : null;
      await tx.communityReward.create({ data: {
        kind: correction ? 'PENALTY_CORRECTION' : 'PENALTY_DEBIT', points: correction ? existing.points : -existing.points,
        userId: report.reporterId, reviewerId: actorId, groundReportId: reportId, reviewRevision: existing.revision,
        policy: existing.policy.version, policyEffectiveAt: existing.policy.effectiveAt, penaltyId: existing.id,
        originalId: original?.id, reason: decision.reason,
        citizenReason: correction ? decision.reason : existing.noticeReason, createdAt: now
      } });
      status = correction ? 'CORRECTED' : 'POSTED';
      break;
    }
  }
  const event = await tx.groundPenaltyEvent.create({ data: {
    caseId: existing.id, actorId, action, reason: 'reason' in decision ? decision.reason : undefined
  } });
  await tx.groundPenaltyCase.update({ where: { id: existing.id }, data: { status, ...receipt } });
  await queueNotice(tx, event.id, 'GROUND_PENALTY_' + status, { owner: report.reporterId, destination: { kind: 'PENALTY', id: reportId } });
  if (action === 'APPEAL') {
    for (const reviewer of await tx.user.findMany({ where: { id: { in: caseRules.appealReviewers,
      notIn: [existing.finderId, existing.authorizerId, existing.reporterId] },
      role: 'ADMIN', isActive: true, ...(localExercise() ? { demoGroundReviewer: true } : {
        jurisdictionGrants: { some: { jurisdictionKey: communityDeployment()?.jurisdictionKey, role: 'ADMIN',
          permission: 'REVIEW', ...activeGrant(now) } }
      }) }, select: { id: true } })) {
      await queueNotice(tx, event.id, 'GROUND_PENALTY_APPEALED', { owner: reviewer.id, destination: { kind: 'PENALTY', id: reportId } });
    }
  }
  return view();
}

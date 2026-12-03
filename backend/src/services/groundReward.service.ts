import { communityDeployment, communityRecordScope, lockGroundReviewer } from './communityDeployment.js';
import type { Prisma } from '@prisma/client';
import { communicationEnabled, queueNotice } from './communication.service.js';
import { readGroundPhoto } from './groundReportEvidence.js';
import { ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError } from '../utils/errors.js';

type Tx = Prisma.TransactionClient;
type Decision = { revision: number; reason: string; citizenReason: string; action: 'CREDIT' | 'REVERSE' };
const entriesSelect = {
  id: true,
  kind: true,
  points: true,
  reviewRevision: true,
  originalId: true,
  policy: true,
  policyChangeId: true,
  policyEffectiveAt: true,
  createdAt: true,
  reason: true,
  citizenReason: true,
  reviewerId: true,
} as const;

function eligibility(
  report: { status: string; description: string; submittedPhotoCount: number | null; reporterId: string },
  review: { status: string; actorId: string; useful: boolean | null; rewardEvidence: string | null } | null
) {
  if (report.status !== 'VERIFIED') return report.status;
  if (!review || review.status !== 'VERIFIED' || review.actorId === report.reporterId)
    return 'INDEPENDENT_REVIEW_REQUIRED';
  if (review.rewardEvidence === 'DUPLICATE') return 'DUPLICATE';
  if (!review.useful) return 'NOT_USEFUL';
  const length = Array.from(report.description.trim()).length;
  if (
    length < 10 ||
    Array.from(report.description).length > 2000 ||
    !report.submittedPhotoCount ||
    report.submittedPhotoCount > 5 ||
    review.rewardEvidence !== 'CORROBORATED_UNIQUE'
  ) {
    return 'INSUFFICIENT_EVIDENCE';
  }
  return 'ELIGIBLE';
}

export async function readGroundRewardPolicy(tx: Tx) {
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT UTC_TIMESTAMP(3) AS now`;
  const policy = await tx.groundRewardPolicyChange.findFirst({
    where: { effectiveAt: { lte: now }, authority: communityDeployment()?.jurisdictionKey },
    orderBy: { id: 'desc' },
  });
  const enabled =
    policy?.state === 'ACTIVE' &&
    policy.version === 'ground-v1' &&
    [policy.approvalRef, policy.termsRef, policy.reconciliationRef, policy.appealRef, policy.authority].every(
      (ref) => ref?.trim()
    );
  return { now, policy, enabled };
}

export async function groundReward(
  tx: Tx,
  id: string,
  actorId: string,
  options: { owner?: boolean; decision?: Decision } = {}
) {
  const decision = options.decision;
  if (decision) await tx.$queryRaw`SELECT id FROM ground_reports WHERE id = ${id} FOR UPDATE`;
  const report = await tx.groundReport.findFirst({
    where: { id, responseToId: null, ...(options.owner ? { reporterId: actorId } : communityRecordScope()) },
    select: {
      reporterId: true,
      status: true,
      revision: true,
      description: true,
      submittedPhotoCount: true,
      createdAt: true,
    },
  });
  if (!report) throw new NotFoundError('Ground report unavailable.');
  if (decision) {
    // All ground-credit writers take the contributor lock before reading the UTC bucket.
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${report.reporterId} FOR UPDATE`;
    await lockGroundReviewer(tx, actorId);
    if (actorId === report.reporterId) throw new ForbiddenError('An independent authorized Admin is required.');
    await tx.$queryRaw`SELECT id FROM ground_reward_policy_changes WHERE id = 1 FOR SHARE`;
  }
  const { now, policy, enabled } = await readGroundRewardPolicy(tx);
  const review = await tx.groundReportReview.findUnique({
    where: { reportId_revision: { reportId: id, revision: report.revision } },
  });
  const entries = await tx.communityReward.findMany({
    where: { groundReportId: id, kind: { in: ['GROUND_CREDIT', 'GROUND_REVERSAL'] } },
    select: entriesSelect,
    orderBy: { createdAt: 'asc' },
  });
  const credit = entries.find((entry) => entry.kind === 'GROUND_CREDIT');
  const reversal = entries.find((entry) => entry.kind === 'GROUND_REVERSAL');
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const used = await tx.communityReward.count({
    where: {
      userId: report.reporterId,
      kind: 'GROUND_CREDIT',
      createdAt: { gte: day, lt: new Date(day.getTime() + 86400000) },
    },
  });
  const capped = await tx.caseCustodyEvent.findFirst({
    where: { groundReportId: id, action: 'GROUND_REWARD_CAP' },
    select: { id: true },
  });
  const replacement = await tx.groundReport.findFirst({
    where: { responseToId: id, submittedPhotoCount: { gt: 0 } },
    orderBy: { responseToRevision: 'desc' },
    select: { id: true, submittedPhotoCount: true },
  });
  const activeCount = replacement?.submittedPhotoCount ?? report.submittedPhotoCount;
  const actualCount = await tx.groundReportPhoto.count({ where: { reportId: replacement?.id ?? id } });
  const evidence = eligibility(
    { ...report, submittedPhotoCount: activeCount === actualCount ? activeCount : null },
    review
  );
  const reason = reversal
    ? 'REVERSED'
    : credit
      ? 'CREDITED'
      : evidence !== 'ELIGIBLE'
        ? evidence
        : !enabled
          ? 'DISABLED'
          : report.createdAt < policy!.effectiveAt || report.createdAt < policy!.recordedAt
            ? 'BEFORE_ACTIVATION'
            : capped || used >= 3
              ? 'DAILY_CAP'
              : 'ELIGIBLE';
  const state = {
    state: enabled ? 'ACTIVE' : 'DISABLED',
    eligibility: evidence,
    reason,
    revision: report.revision,
    utcDate: day.toISOString().slice(0, 10),
    used,
    capReached: used >= 3,
    version: policy?.version ?? 'ground-v1',
    effectiveAt: policy?.effectiveAt,
    review: review && {
      revision: review.revision,
      actorId: review.actorId,
      reason: review.notes,
      createdAt: review.createdAt,
    },
    entries,
  };
  if (!decision) return state;
  if (decision.action === 'CREDIT' && credit) return state;
  if (decision.action === 'REVERSE' && (!credit || credit.reviewerId === actorId)) {
    throw new ForbiddenError('Reversal requires an existing credit and an independent correction reviewer.');
  }
  if (decision.action === 'REVERSE' && reversal) return state;
  if (decision.revision !== report.revision)
    throw new ConflictError('Refresh the human review before posting.');
  if (decision.action === 'CREDIT' && reason === 'DAILY_CAP') {
    if (!capped)
      await tx.caseCustodyEvent.create({
        data: {
          groundReportId: id,
          actorId,
          action: 'GROUND_REWARD_CAP',
          resourceId: String(report.revision),
        },
      });
    return state;
  }
  if (decision.action === 'CREDIT' && reason !== 'ELIGIBLE')
    throw new ConflictError('Ground credit unavailable: ' + reason);
  if (!communicationEnabled())
    throw new ServiceUnavailableError('The reward notification outbox is unavailable.');
  const reversing = decision.action === 'REVERSE';
  if (!reversing) {
    const photos = await tx.groundReportPhoto.findMany({
      where: { reportId: replacement?.id ?? id },
      select: { reportId: true, position: true, derivativeSha256: true, sealedJpeg: true },
      orderBy: { position: 'asc' },
    });
    if (
      !photos.length ||
      photos.length !== (replacement?.submittedPhotoCount ?? report.submittedPhotoCount) ||
      photos.some((photo, i) => photo.position !== i + 1)
    )
      throw new ConflictError('The reviewed photo set is incomplete.');
    photos.forEach(readGroundPhoto);
  }
  if (reversing) {
    const balance = await tx.communityReward.aggregate({ where: { userId: report.reporterId }, _sum: { points: true } });
    if ((balance._sum.points ?? 0) < credit!.points) throw new ConflictError('The configured correction cannot reduce the balance below zero.');
  }
  const entry = await tx.communityReward.create({
    data: {
      kind: reversing ? 'GROUND_REVERSAL' : 'GROUND_CREDIT',
      points: reversing ? -5 : 5,
      groundReportId: id,
      reviewRevision: reversing ? credit!.reviewRevision : report.revision,
      originalId: reversing ? credit!.id : null,
      policy: reversing ? credit!.policy : policy!.version,
      policyChangeId: reversing ? credit!.policyChangeId : policy!.id,
      policyEffectiveAt: reversing ? credit!.policyEffectiveAt : policy!.effectiveAt,
      createdAt: now,
      userId: report.reporterId,
      reviewerId: actorId,
      reason: decision.reason,
      citizenReason: decision.citizenReason,
    },
    select: entriesSelect,
  });
  await queueNotice(tx, entry.id, reversing ? 'GROUND_REWARD_REVERSED' : 'GROUND_REWARD_CREDITED', {
    owner: report.reporterId, destination: { kind: 'GROUND_REPORT', id },
  });
  return {
    ...state,
    reason: reversing ? 'REVERSED' : 'CREDITED',
    used: used + (reversing ? 0 : 1),
    capReached: used + (reversing ? 0 : 1) >= 3,
    entries: [...entries, entry],
  };
}

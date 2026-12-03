import { communityEnabled, communityRecordScope } from './communityDeployment.js';
import type { Prisma, PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { readGroundPhoto } from './groundReportEvidence.js';
import { assessSyntheticGround, type GroundModelPhoto } from '../integrations/facultyModel.js';

const maxAttempts = 3;
const leaseMs = 60_000;

export function groundAssessmentsEnabled() {
  return communityEnabled() &&
    process.env.GROUND_REPORTS_ENABLED === 'true';
}

const mentions = [
  ['WATER_ACCUMULATION', /\b(waterlogging|standing water|flooding|water entering)\b/i],
  ['HEAVY_RAIN', /\b(heavy rain|downpour|torrential rain)\b/i],
  ['ROAD_OBSTRUCTION', /\b(blocked road|road blocked|fallen tree)\b/i],
  ['FIRE_OR_SMOKE', /\b(fire|smoke)\b/i],
  ['STRUCTURAL_DAMAGE', /\b(bridge crack|collapsed building|building damage)\b/i],
  ['LANDSLIDE', /\b(landslide|mudslide|rockfall)\b/i]
] as const;

export function extractGroundIntelligence(description: string, category: string) {
  return {
    version: 'reported-mentions-v1',
    source: 'CITIZEN_TEXT',
    declaredCategory: category,
    mentions: mentions.filter(([, expression]) => expression.test(description)).map(([kind]) => kind)
  };
}

export function assessmentState(row: {
  assessmentAt: Date | null;
  assessmentFailedAt: Date | null;
  assessmentLeaseUntil: Date | null;
}, now = new Date()) {
  if (row.assessmentAt) return 'COMPLETE';
  if (row.assessmentLeaseUntil && row.assessmentLeaseUntil > now) return 'PROCESSING';
  if (row.assessmentFailedAt) return 'FAILED';
  return 'QUEUED';
}

function eligible(now: Date): Prisma.GroundReportWhereInput {
  return { ...communityRecordScope(), assessmentAt: null, assessmentAttempts: { lt: maxAttempts }, AND: [
    { OR: [{ assessmentRetryAt: null }, { assessmentRetryAt: { lte: now } }] },
    { OR: [{ assessmentLeaseUntil: null }, { assessmentLeaseUntil: { lte: now } }] }
  ] };
}

const jobFields = {
  id: true, createdAt:true, description: true, type: true, assessmentAttempts: true, assessmentGeneration: true,
  submittedPhotoCount: true, responseToId: true, responseToRevision: true,
  observedAt: true, locationCapturedAt: true, locationAccuracyM: true
} as const;
type Job = Prisma.GroundReportGetPayload<{select: typeof jobFields}>;

async function evidenceFor(db: PrismaClient, job: Job) {
  let owner = {id: job.id, submittedPhotoCount: job.submittedPhotoCount};
  if (job.submittedPhotoCount === 0 && job.responseToId && job.responseToRevision !== null) {
    // A clarification inherits the last complete photo set as of its own immutable revision.
    owner = await db.groundReport.findFirst({
      where: {responseToId: job.responseToId, responseToRevision: {lt: job.responseToRevision}, submittedPhotoCount: {gt: 0}},
      orderBy: {responseToRevision:'desc'}, select: {id:true, submittedPhotoCount:true}
    }) ?? await db.groundReport.findUniqueOrThrow({where:{id:job.responseToId}, select:{id:true, submittedPhotoCount:true}});
  }
  const rows = await db.groundReportPhoto.findMany({where:{reportId:owner.id}, orderBy:{position:'asc'},
    select:{reportId:true, position:true, sourceSha256:true, derivativeSha256:true, sealedJpeg:true}});
  const photos: GroundModelPhoto[] = [];
  const duplicateIndicators: string[] = [];
  const seen = new Map<string,number>();
  for (let position = 1; position <= (owner.submittedPhotoCount ?? 0); position++) {
    const row = rows.find(photo => photo.position === position);
    let jpeg: string | null = null;
    if (row) {
      try { jpeg = readGroundPhoto(row); } catch { /* Retain the declared slot on custody failure. */ }
      const previous = seen.get(row.sourceSha256);
      if (previous !== undefined) duplicateIndicators.push(`Photos ${previous} and ${position} have identical submitted bytes.`);
      else seen.set(row.sourceSha256, position);
    }
    photos.push({position, sha256:row?.derivativeSha256 ?? null, jpeg});
  }
  // Duplicate matching follows the same deployment jurisdiction as the assessment queue.
  if (seen.size) {
    const root = job.responseToId ?? job.id;
    const previous = await db.groundReportPhoto.groupBy({by:['sourceSha256'],
      where:{sourceSha256:{in:[...seen.keys()]},report:{...communityRecordScope(),createdAt:{lt:job.createdAt},id:{not:root},
        OR:[{responseToId:null},{responseToId:{not:root}}]}},
    });
    for (const row of previous) duplicateIndicators.push(
      `Photo ${seen.get(row.sourceSha256)} repeats exact file bytes from an earlier report. Independent review required.`);
  }
  return {ownerId:owner.id, photos, duplicateIndicators};
}

export function classifyGroundAdvisory(
  model: Pick<Awaited<ReturnType<typeof assessSyntheticGround>>, 'label' | 'consistency' | 'images'>,
  hasDuplicateIndicators: boolean
) {
  if (hasDuplicateIndicators || !model.images.length ||
      model.images.some(image => image.status !== 'classified' || image.quality !== 'acceptable')) {
    return 'UNCERTAIN';
  }
  if (model.label === 'likely_genuine' && ['CONSISTENT', 'PARTIALLY_CORROBORATED'].includes(model.consistency)) return 'CORRECT';
  if (model.label === 'suspicious' && model.consistency === 'INCONSISTENT') return 'FAKE';
  return 'UNCERTAIN';
}

export async function processGroundAssessments(db: PrismaClient, predict = assessSyntheticGround, now = new Date()) {
  const jobs = await db.groundReport.findMany({
    where: eligible(now), orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 4, select: jobFields
  });
  // Serialize bounded requests per worker so one report's photos fit the service timeout.
  for (const job of jobs) {
    const {id, assessmentGeneration, assessmentAttempts} = job;
    const attempt = assessmentAttempts + 1;
    const until = new Date(Math.max(Date.now(), now.getTime()) + leaseMs);
    const claimed = await db.groundReport.updateMany({
      where: {id, ...eligible(now), assessmentGeneration, assessmentAttempts},
      data: {assessmentLeaseUntil: until, assessmentAttempts: {increment: 1}}
    });
    if (!claimed.count) continue;
    const assessmentId = randomUUID();
    let result: Prisma.InputJsonObject | undefined;
    let completedAt: Date | null = null;
    let outcome = 'EVIDENCE_UNAVAILABLE';
    try {
      const {ownerId, photos, duplicateIndicators} = await evidenceFor(db, job);
      outcome = 'SERVICE_UNAVAILABLE';
      const {features: _features, ...model} = await predict({description:job.description, photos});
      result = {...model, assessmentId, reportId:job.responseToId ?? id, submissionId:id, photoSetId:ownerId,
        evidenceRevision:job.responseToRevision === null ? 1 : job.responseToRevision + 1,
        evidenceSource:'COMMITTED_REVIEW_DERIVATIVE', duplicateIndicators, advisoryOutcome:'HUMAN_REVIEW_REQUIRED',
        classification: classifyGroundAdvisory(model, duplicateIndicators.length > 0),
        classificationVersion: 'ground-advisory-v3',
        submittedContext: { category: job.type, observedAt: job.observedAt?.toISOString() ?? null,
          locationCapturedAt: job.locationCapturedAt?.toISOString() ?? null,
          locationAccuracyMeters: job.locationAccuracyM,
          locationProvenance: job.locationCapturedAt ? 'CITIZEN_SUBMITTED' : 'UNAVAILABLE' },
        intelligence:extractGroundIntelligence(job.description, job.type)};
      const transient = model.images.some(image => ['not_classified','no_image'].includes(image.status));
      const unreadable = model.images.some(image => image.status === 'unreadable');
      outcome = transient ? 'IMAGE_UNAVAILABLE' : unreadable ? 'PARTIAL_EVIDENCE' : 'ASSESSED';
      if (!transient) completedAt = new Date(model.generatedAt);
    } catch { /* Store a minimized failure for this attempt. Intake and review stay available. */ }
    await db.$transaction(async tx => {
      const updated = await tx.groundReport.updateMany({
        where: {id, assessmentLeaseUntil:until, assessmentGeneration, assessmentAttempts:attempt},
        data: {assessment: result, assessmentAt:completedAt, assessmentLeaseUntil:null,
          assessmentFailedAt:completedAt ? null : now, assessmentRetryAt:completedAt ? null : new Date(now.getTime()+leaseMs*attempt)}
      });
      if (updated.count) await tx.groundAssessmentRun.create({data:{
        id:assessmentId, reportId:id, generation:assessmentGeneration, attempt, outcome, result
      }});
    });
  }
  const expired = await db.groundReport.findMany({where:{
    assessmentAt:null, assessmentAttempts:{gte:maxAttempts}, assessmentLeaseUntil:{lte:now}
  }, take:20, select:{id:true,assessmentGeneration:true,assessmentAttempts:true,assessmentLeaseUntil:true}});
  for (const row of expired) await db.$transaction(async tx => {
    const changed = await tx.groundReport.updateMany({where:row,data:{assessmentLeaseUntil:null,assessmentFailedAt:now}});
    if (changed.count) await tx.groundAssessmentRun.create({data:{id:randomUUID(),reportId:row.id,
      generation:row.assessmentGeneration,attempt:row.assessmentAttempts,outcome:'LEASE_EXPIRED'}});
  });
}

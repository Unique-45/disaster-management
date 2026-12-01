import type { Prisma, PrismaClient } from '@prisma/client';
import { validateSyntheticReport } from '../integrations/facultyModel.js';

const maxAttempts = 3;
const leaseMs = 60_000;

export function groundAssessmentsEnabled() {
  return process.env.RESQ_LOCAL_DEMO === 'true' && process.env.NODE_ENV !== 'production' &&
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
  return { assessmentAt: null, assessmentAttempts: { lt: maxAttempts }, AND: [
    { OR: [{ assessmentRetryAt: null }, { assessmentRetryAt: { lte: now } }] },
    { OR: [{ assessmentLeaseUntil: null }, { assessmentLeaseUntil: { lte: now } }] }
  ] };
}

export async function processGroundAssessments(db: PrismaClient, predict = validateSyntheticReport, now = new Date()) {
  const jobs = await db.groundReport.findMany({
    where: eligible(now), orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 4,
    select: { id: true, description: true, type: true, assessmentAttempts: true }
  });
  await Promise.all(jobs.map(async ({ id, description, type, assessmentAttempts }) => {
    const until = new Date(now.getTime() + leaseMs);
    const claimed = await db.groundReport.updateMany({
      where: { id, ...eligible(now), assessmentAttempts },
      data: { assessmentLeaseUntil: until, assessmentAttempts: { increment: 1 } }
    });
    if (claimed.count !== 1) return;
    try {
      const { label, score, indicators, model, trainingData, generatedAt } = await predict({ description });
      await db.groundReport.updateMany({
        where: { id, assessmentLeaseUntil: until },
        data: {
          assessment: { label, score, indicators, model, trainingData, generatedAt,
            intelligence: extractGroundIntelligence(description, type) },
          assessmentAt: new Date(generatedAt), assessmentLeaseUntil: null, assessmentRetryAt: null, assessmentFailedAt: null
        }
      });
    } catch {
      await db.groundReport.updateMany({
        where: { id, assessmentLeaseUntil: until },
        data: {
          assessmentFailedAt: now, assessmentLeaseUntil: null,
          assessmentRetryAt: new Date(now.getTime() + leaseMs * (assessmentAttempts + 1))
        }
      });
    }
  }));
  // A worker that died after claiming its last attempt leaves a recoverable, visible failure.
  await db.groundReport.updateMany({
    where: { assessmentAt: null, assessmentAttempts: { gte: maxAttempts }, assessmentLeaseUntil: { lte: now } },
    data: { assessmentLeaseUntil: null, assessmentFailedAt: now }
  });
}

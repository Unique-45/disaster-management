import { createHash, randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { acceptedAreaEvidence, areaCoordinates, areaRadiusKm } from './areaIntelligence.service.js';
import { groundAssessmentsEnabled } from './groundAssessment.service.js';
import { assessModelArea, weatherSourceDeadline } from '../integrations/facultyModel.js';
import { AppError } from '../utils/errors.js';
import { distanceKm } from '../utils/distance.js';

const windowMs = 10 * 60_000;
const retentionMs = 24 * 60 * 60_000;
const maxAttempts = 3;
const pointConditions = [
  'heavy_rain', 'waterlogging_flooding', 'storm_damage', 'infrastructure_damage',
  'fire', 'landslide', 'drainage_overflow', 'debris'
];
type Point = { latitude: number; longitude: number };
type Db = Prisma.TransactionClient;
export const localizedWeatherEnabled = () => groundAssessmentsEnabled() &&
  process.env.RESQ_LOCALIZED_WEATHER === 'true';

export function weatherArea(point: Point) {
  // Weather lookups are shared by a coarse cell without retaining a user's exact query.
  const lat = Math.round(point.latitude * 20);
  const lon = ((Math.round(point.longitude * 20) + 3600) % 7200 + 7200) % 7200 - 3600;
  return { latitude: lat / 20, longitude: lon / 20, areaKey: lat + '/' + lon };
}

async function snapshot(db: Db, point: Point, now: Date) {
  const accepted = await acceptedAreaEvidence(db, null, now, point);
  const since = new Date(now.getTime() - 2 * 3600_000 + 1);
  const incidents = await db.incidentReport.findMany({
    where: { verificationStatus: 'VERIFIED', status: { in: ['VERIFIED', 'ASSIGNED', 'IN_PROGRESS'] },
      locationSource: { in: ['GPS', 'USER_PIN'] }, ...areaCoordinates(point),
      locationCapturedAt: { gte: since, lte: now }, createdAt: { gte: since, lte: now } },
    select: { id: true, incidentType: true, latitude: true, longitude: true, updatedAt: true, createdAt: true, locationCapturedAt: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 251
  });
  const coverageLimited = accepted.limited || incidents.length > 250;
  const verified = incidents.length > 250 ? [] : incidents.filter(row =>
    row.latitude !== null && row.longitude !== null &&
    distanceKm(point.latitude, point.longitude, row.latitude, row.longitude) <= areaRadiusKm);
  const key = createHash('sha256').update(JSON.stringify([
    accepted.evidence.map(item => [item.reportId, item.reviewRevision, item.assessmentId]).sort(),
    verified.map(item => [item.id, item.updatedAt.toISOString()]).sort(), coverageLimited
  ])).digest('hex');
  const evidenceExpiry = Math.min(Infinity,
    ...accepted.evidence.map(row => Date.parse(row.expiresAt)),
    ...verified.map(row => Math.min(row.createdAt.getTime(), row.locationCapturedAt!.getTime()) + 2 * 3600_000));
  return { ...accepted, key, coverageLimited, verified, evidenceExpiry };
}

function aggregate(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort(([first], [second]) => first.localeCompare(second))
    .map(([kind, count]) => ({ kind, count }));
}

export async function localizedWeatherRead(db: PrismaClient, requested: Point, now = new Date()) {
  const point = weatherArea(requested);
  const bucket = Math.floor(now.getTime() / windowMs);
  const { key, evidenceExpiry } = await snapshot(db, point, now);
  const end = new Date(Math.min((bucket + 1) * windowMs, evidenceExpiry));
  const identity = { areaKey: point.areaKey, bucket, evidenceKey: key };
  const result = await db.localizedWeatherAssessment.findUnique({
    where: { areaKey_bucket_evidenceKey: identity },
    select: { state: true, assessedAt: true, validUntil: true, result: true },
  });
  if (!result) {
    try {
      await db.$transaction(async tx => {
        if (await tx.localizedWeatherAssessment.count({ where: { bucket } }) >= 120) {
          throw new AppError(429, 'LOCAL_WEATHER_CAPACITY', 'The localized weather queue is full for this window.');
        }
        await tx.localizedWeatherAssessment.createMany({
          data: { ...point, bucket, evidenceKey: key, validUntil: end, state: 'QUEUED', retryAt: now, createdAt: now },
          skipDuplicates: true
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034')) throw error;
      if (await db.localizedWeatherAssessment.count({ where: identity }) === 0) {
        throw new AppError(429, 'LOCAL_WEATHER_CAPACITY', 'Localized weather is busy. Try again shortly.');
      }
    }
  }
  const expired = result && result.validUntil <= now;
  return {
    area: { latitude: point.latitude, longitude: point.longitude, radiusKm: areaRadiusKm },
    state: expired ? 'UNAVAILABLE' : result?.state ?? 'QUEUED',
    ...(expired && { freshness: 'STALE' }), assessedAt: result?.assessedAt ?? null,
    validUntil: result?.validUntil ?? end, result: expired ? null : result?.result ?? null
  };
}

export async function processLocalizedWeather(db: PrismaClient, infer = assessModelArea, now = new Date()) {
  const due: Prisma.LocalizedWeatherAssessmentWhereInput = {
    state: { in: ['QUEUED', 'RETRY_REQUIRED', 'PROCESSING'] }, retryAt: { lte: now },
    validUntil: { gt: now }, attempts: { lt: maxAttempts },
    OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
  };
  const jobs = await db.localizedWeatherAssessment.findMany({
    where: due, orderBy: [{ retryAt: 'asc' }, { id: 'asc' }], take: 2
  });
  for (const job of jobs) {
    const token = randomUUID();
    const claimed = await db.localizedWeatherAssessment.updateMany({
      where: { id: job.id, attempts: job.attempts, AND: [due] },
      data: { state: 'PROCESSING', leaseToken: token, leaseUntil: new Date(now.getTime() + 60_000),
        attempts: { increment: 1 } }
    });
    if (!claimed.count) continue;
    const where = { id: job.id, leaseToken: token };
    const inputs = await snapshot(db, job, now);
    if (inputs.key !== job.evidenceKey) {
      await db.localizedWeatherAssessment.updateMany({ where,
        data: { state: 'SUPERSEDED', leaseToken: null, leaseUntil: null } });
      continue;
    }
    let output: Awaited<ReturnType<typeof infer>> | undefined;
    let validUntil = job.validUntil;
    try {
      output = await infer({ latitude: job.latitude, longitude: job.longitude, radiusKm: areaRadiusKm,
        kind: 'forecast', asOf: now.toISOString(), reports: inputs.reports });
      if (output.estimatedWeather) {
        const sourceDeadline = weatherSourceDeadline(output.sourceEvidence, now);
        if (!sourceDeadline) output = undefined;
        else if (sourceDeadline < validUntil) validUntil = sourceDeadline;
      }
    } catch { /* Retry the same fenced job without publishing inference errors. */ }
    const result = {
      mode: output?.dataMode ?? 'UNAVAILABLE', forecast: output?.estimatedWeather ?? null,
      sources: output?.sourceEvidence ?? [], providers: output?.providerStates ?? [],
      providerNotes: output?.notes ?? [],
      limitations: output?.limitations ?? ['Weather assessment is currently unavailable.'],
      acceptedReports: inputs.reports.length,
      communityObservations: aggregate(inputs.reports.flatMap(r => r.groundData.filter(v => pointConditions.includes(v)))),
      verifiedIncidents: aggregate(inputs.verified.map(row => row.incidentType)),
      coverageLimited: inputs.coverageLimited,
    };
    const needsRetry = !output?.estimatedWeather && job.attempts + 1 < maxAttempts;
    await db.localizedWeatherAssessment.updateMany({ where, data: {
      state: output?.estimatedWeather ? 'READY' : needsRetry ? 'RETRY_REQUIRED' : 'UNAVAILABLE',
      result, validUntil, evidence: { reports: inputs.evidence, verifiedIncidents: inputs.verified.map(row => ({
        id: row.id, updatedAt: row.updatedAt.toISOString()
      })) }, assessedAt: now, leaseToken: null, leaseUntil: null,
      retryAt: new Date(now.getTime() + 30_000 * (2 ** job.attempts)),
    } });
  }
  // Recover a last-attempt process death and retain bounded history for review.
  await db.localizedWeatherAssessment.updateMany({ where: { state: 'PROCESSING', attempts: { gte: maxAttempts },
    leaseUntil: { lte: now }, validUntil: { gt: now } }, data: { state: 'UNAVAILABLE', leaseUntil: null, leaseToken: null } });
  const expired = await db.localizedWeatherAssessment.findMany({
    where: { validUntil: { lt: new Date(now.getTime() - retentionMs) } }, take: 40, select: { id: true }
  });
  if (expired.length) await db.localizedWeatherAssessment.deleteMany({ where: { id: { in: expired.map(row => row.id) } } });
}

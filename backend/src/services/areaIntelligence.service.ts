import { randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { exerciseJurisdiction } from './jurisdiction.service.js';
import { assessModelArea } from '../integrations/facultyModel.js';
import { distanceKm } from '../utils/distance.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';

export const areaRadiusKm = 5;
export const phase5AreaEnabled = () => exerciseJurisdiction() && process.env.RESQ_PHASE5_AREA === 'true';
const maxAge = 2 * 3600_000;
const maxCandidates = 250;
type Tx = Prisma.TransactionClient;
type AreaInput = Parameters<typeof assessModelArea>[0];
const assessmentOutput = Prisma.validator<Prisma.AreaIntelligenceAssessmentSelect>()({
  id: true, state: true, mode: true, result: true, createdAt: true, validUntil: true, alertId: true
});

export function areaCoordinates(point: { latitude: number; longitude: number }) {
  // The exact radius is enforced after lookup. Longitude wraps across the date line.
  const latitude = { gte: point.latitude - 0.046, lte: point.latitude + 0.046 };
  const radius = Math.min(180, 0.046 / Math.cos((Math.min(89.999, Math.abs(point.latitude) + 0.046)) * Math.PI / 180));
  const low = point.longitude - radius;
  const high = point.longitude + radius;
  return {
    latitude,
    ...(low < -180 ? { OR: [{ longitude: { gte: low + 360 } }, { longitude: { lte: high } }] }
      : high > 180 ? { OR: [{ longitude: { gte: low } }, { longitude: { lte: high - 360 } }] }
      : { longitude: { gte: low, lte: high } }),
  };
}

export async function acceptedAreaEvidence(db: Tx, incidentId: string | null, now: Date, point: {
  latitude: number; longitude: number;
}) {
  const since = new Date(now.getTime() - maxAge + 1);
  const fresh = { gte: since, lte: now };
  const location = { ...areaCoordinates(point), observedAt: fresh, locationCapturedAt: fresh };
  const roots = await db.groundReport.findMany({
    where: { ...(incidentId !== null ? { incidentId } : {}), status: 'VERIFIED', responseToId: null, relatedId: null,
      OR: [location, { responses: { some: location } }] },
    orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], take: maxCandidates + 1,
    select: {
      id: true, reporterId: true, revision: true, assessmentGeneration: true, assessmentAt: true,
      observedAt: true, latitude: true, longitude: true, locationCapturedAt: true,
      reviews: { orderBy: { revision: 'desc' }, take: 1, select: { revision: true, status: true, incidentId: true, rewardEvidence: true, actorId: true } },
      responses: { orderBy: { responseToRevision: 'desc' }, take: 1, select: {
        id: true, responseToRevision: true, assessmentGeneration: true, assessmentAt: true,
        observedAt: true, latitude: true, longitude: true, locationCapturedAt: true
      } }
    }
  });
  const reports: AreaInput['reports'] = [];
  const evidence: { reportId: string; reviewRevision: number; submissionId: string; assessmentId: string; modelVersion: string; modelSha256: string; observedAt: string; expiresAt: string }[] = [];
  const seen = new Set<string>();
  const seenImages = new Set<string>();
  if (roots.length > maxCandidates) return { reports, evidence, limited: true };
  const submissions = roots.map(root => root.responses[0] ?? root);
  const runs = await db.groundAssessmentRun.findMany({
    where: { OR: submissions.map(row => ({ reportId: row.id, generation: row.assessmentGeneration })),
      outcome: 'ASSESSED' },
    orderBy: [{ attempt: 'desc' }]
  });
  const bySubmission = new Map(runs.reverse().map(row => [row.reportId, row]));
  for (const root of roots) {
    const review = root.reviews[0];
    if (seen.has(root.reporterId) || review?.revision !== root.revision || review.status !== 'VERIFIED' ||
        review.actorId === root.reporterId || (incidentId !== null && review.incidentId !== incidentId) ||
        review.rewardEvidence === 'DUPLICATE') continue;
    const row = root.responses[0] ?? root;
    const { latitude, longitude, observedAt, locationCapturedAt } = row;
    if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
        !observedAt || observedAt < since || observedAt > now ||
        !locationCapturedAt || locationCapturedAt < since || locationCapturedAt > now ||
        distanceKm(point.latitude, point.longitude, latitude, longitude) > areaRadiusKm) continue;
    const evidenceRevision = (root.responses[0]?.responseToRevision ?? 0) + 1;
    const run = bySubmission.get(row.id);
    const evaluated = run?.result;
    if (!run || !row.assessmentAt || !evaluated || typeof evaluated !== 'object' || Array.isArray(evaluated) ||
        evaluated.classification !== 'CORRECT' || !['ground-advisory-v2', 'ground-advisory-v3'].includes(String(evaluated.classificationVersion)) || evaluated.submissionId !== row.id ||
        evaluated.schemaVersion !== 'ground-model-1/v1' || evaluated.evidenceRevision !== evidenceRevision || !Array.isArray(evaluated.duplicateIndicators) ||
        evaluated.duplicateIndicators.length || !Array.isArray(evaluated.combinedObservations) ||
        typeof evaluated.generatedAt !== 'string' || Date.parse(evaluated.generatedAt) !== row.assessmentAt.getTime()) continue;
    const model = evaluated.model;
    if (!model || typeof model !== 'object' || Array.isArray(model) || typeof model.version !== 'string' ||
        typeof model.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(model.sha256)) continue;
    const conditions = evaluated.combinedObservations.flatMap(item => item && typeof item === 'object' &&
      !Array.isArray(item) && item.mentionedInText === true && Array.isArray(item.photoPositions) &&
      item.photoPositions.length && typeof item.condition === 'string' ? [item.condition] : []);
    if (!conditions.length) continue;
    const images = Array.isArray(evaluated.images) ? evaluated.images.flatMap(image =>
      image && typeof image === 'object' && !Array.isArray(image) && typeof image.sha256 === 'string'
        ? [image.sha256] : []) : [];
    if (images.some(hash => seenImages.has(hash))) continue;
    for (const hash of images) seenImages.add(hash);
    seen.add(root.reporterId);
    reports.push({ reportId: root.id, label: 'likely_genuine', reviewedAccepted: true, latitude, longitude,
      observedAt: observedAt.toISOString(), groundData: [...new Set(conditions)] });
    evidence.push({ reportId: root.id, submissionId: row.id, reviewRevision: review.revision,
      assessmentId: run.id, modelVersion: model.version, modelSha256: model.sha256, observedAt: observedAt.toISOString(),
      expiresAt: new Date(Math.min(observedAt.getTime(), locationCapturedAt.getTime()) + maxAge).toISOString() });
  }
  return { reports, evidence, limited: false };
}

function areaPoint(incident: { latitude: number | null; longitude: number | null; locationSource: string | null; verificationStatus: string }) {
  if (incident.verificationStatus !== 'VERIFIED' || incident.latitude === null || incident.longitude === null ||
      !['GPS', 'USER_PIN'].includes(incident.locationSource ?? '')) return null;
  return { latitude: incident.latitude, longitude: incident.longitude };
}

export async function createAreaAssessment(db: PrismaClient, incidentId: string, requestKey: string, actorId: string,
  infer = assessModelArea, now = new Date()) {
  const incident = await db.incidentReport.findUnique({ where: { id: incidentId } });
  const point = incident && areaPoint(incident);
  if (!point) throw new NotFoundError('A verified incident location is required.');
  const key = { incidentId, requestKey };
  const leaseToken = randomUUID();
  const leaseUntil = new Date(now.getTime() + 30_000);
  const hourEnd = (Math.floor(now.getTime() / 3600_000) + 1) * 3600_000;
  const validUntil = new Date(Math.min(now.getTime() + 900_000, hourEnd));
  const find = () => db.areaIntelligenceAssessment.findUniqueOrThrow({
    where: { incidentId_requestKey: key }, select: assessmentOutput
  });
  const created = await db.areaIntelligenceAssessment.createMany({
    data: { ...key, ...point, actorId, state: 'PROCESSING', mode: 'UNAVAILABLE',
      evidence: {}, validUntil, leaseToken, leaseUntil, createdAt: now }, skipDuplicates: true
  });
  if (!created.count) {
    const recovered = await db.areaIntelligenceAssessment.updateMany({
      where: { ...key, actorId, state: 'PROCESSING', leaseUntil: { lte: now } },
      data: { ...point, createdAt: now, validUntil, leaseToken, leaseUntil }
    });
    if (!recovered.count) return find();
  }
  const inputs = await acceptedAreaEvidence(db, incidentId, now, point);
  let result: Awaited<ReturnType<typeof infer>> | undefined;
  let state = 'UNAVAILABLE';
  if (!inputs.limited) {
    try {
      result = await infer({ ...point, radiusKm: areaRadiusKm, kind: 'forecast', asOf: now.toISOString(), reports: inputs.reports });
      if (result.estimatedWeather) state = 'ASSESSMENT_ONLY';
      const corroborating = inputs.reports.filter(r => r.groundData.includes('heavy_rain') || r.groundData.includes('waterlogging_flooding'));
      if (result.dataMode === 'SIMULATED' && result.estimatedWeather?.evidenceStrength === 'MULTIPLE_SOURCES_AGREE' &&
          result.estimatedWeather.rain_mm >= 7.6 && inputs.reports.length >= 5 && corroborating.length >= 2) state = 'EXERCISE_CANDIDATE';
    } catch {
      state = 'RETRYABLE';
    }
  }
  await db.areaIntelligenceAssessment.updateMany({
    where: { ...key, leaseToken, state: 'PROCESSING' },
    data: { state, mode: result?.dataMode ?? 'UNAVAILABLE', leaseToken: null, leaseUntil: null,
      evidence: { references: inputs.evidence, limited: inputs.limited }, result }
  });
  return find();
}

export const areaAssessmentReadback = assessmentOutput;

export async function requireCurrentAreaCandidate(db: Tx, assessment: {
  state: string; mode: string; incidentId: string; latitude: number; longitude: number;
  validUntil: Date; evidence: Prisma.JsonValue
}, now: Date) {
  if (assessment.state !== 'EXERCISE_CANDIDATE' || assessment.mode !== 'SIMULATED' || assessment.validUntil <= now) {
    throw new ConflictError('A current simulation candidate is required.');
  }
  const incident = await db.incidentReport.findUnique({ where: { id: assessment.incidentId } });
  const point = incident && areaPoint(incident);
  if (!point || point.latitude !== assessment.latitude || point.longitude !== assessment.longitude) {
    throw new ConflictError('The verified incident location changed.');
  }
  const current = await acceptedAreaEvidence(db, assessment.incidentId, now, point);
  const saved = assessment.evidence;
  const storedReferences = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved.references : null;
  const ids = (items: unknown[]) => items.map(item => {
    const row = item as { assessmentId?: string; reviewRevision?: number };
    return row.assessmentId + '/' + row.reviewRevision;
  }).sort().join(',');
  if (current.limited || !Array.isArray(storedReferences) || ids(storedReferences) !== ids(current.evidence)) {
    throw new ConflictError('The source evidence changed. Run a fresh assessment.');
  }
}

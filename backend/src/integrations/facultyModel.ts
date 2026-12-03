import { communityDeployment } from '../services/communityDeployment.js';
import { z } from 'zod';
import { ServiceUnavailableError } from '../utils/errors.js';
import { invokePrivateModel, type ModelOperation } from './privateModelTransport.js';

const enabled = () => process.env.RESQ_LOCAL_DEMO === 'true' && process.env.NODE_ENV !== 'production';
const model = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/)
}).strict();
const common = {
  model,
  trainingData: z.literal('SIMULATED'),
  generatedAt: z.string().datetime({ offset: true }),
  score: z.number().min(0).max(1).nullable()
};
const clockToleranceMs = 30_000;

function requireGeneratedDuringRequest(timestamp: string, startedAt: number) {
  const generated = Date.parse(timestamp);
  if (generated < startedAt - clockToleranceMs || generated > Date.now() + clockToleranceMs) {
    throw new ServiceUnavailableError('Model generation time does not match the current request.');
  }
}
export const validationFeatures = z.object({ description: z.string().min(1).refine(text => Array.from(text).length <= 2000) }).strict();
export const priorityFeatures = z.object({
  category: z.enum(['FLOOD', 'FIRE', 'EARTHQUAKE', 'ACCIDENT', 'MEDICAL']),
  severity: z.number().int().min(1).max(4),
  people: z.number().int().min(0).max(20),
  competing: z.number().int().min(0).max(5)
}).strict();

const healthResponse = z.object({
  status: z.literal('AVAILABLE'), trainingData: z.literal('SIMULATED'),
  models: z.array(model).length(2)
}).strict();
const validationResponse = z.object({
  ...common, features: validationFeatures, label: z.enum(['likely_genuine', 'suspicious', 'uncertain']),
  indicators: z.array(z.string().max(250)).max(5)
}).strict();
const priorityResponse = z.object({
  ...common, features: priorityFeatures, label: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
}).strict();

async function call<T>(operation: Exclude<ModelOperation, 'assignedRoute'>, schema: z.ZodType<T>, input?: unknown): Promise<T> {
  const origin = process.env.RESQ_AI_ORIGIN;
  const sharedKey = process.env.RESQ_AI_SHARED_KEY;
  if ((!enabled() && !(operation === 'ground' && communityDeployment())) || (!origin || !/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(origin)) || !sharedKey || sharedKey.length < 32) {
    throw new ServiceUnavailableError('The local trained-model service is unavailable.');
  }
  try {
    const result = await invokePrivateModel(operation, {
      base: origin, key: sharedKey, timeoutMs: operation === 'ground' ? 10_000 : 3500
    }, input);
    return schema.parse(result);
  } catch {
    throw new ServiceUnavailableError('The local model service did not return a valid result.');
  }
}

export async function facultyModelStatus() {
  const checkedAt = new Date().toISOString();
  try {
    return { ...await call('health', healthResponse), checkedAt };
  } catch {
    return {
      status: 'UNAVAILABLE' as const, checkedAt,
      reason: enabled() && process.env.RESQ_AI_ORIGIN ? 'MODEL_SERVICE_UNAVAILABLE' : 'MODEL_SERVICE_UNCONFIGURED'
    };
  }
}

export async function validateSyntheticReport(input: z.infer<typeof validationFeatures>) {
  const startedAt = Date.now();
  const result = await call('validation', validationResponse, validationFeatures.parse(input));
  if (result.features.description !== input.description) throw new ServiceUnavailableError('Model result could not be matched to the request.');
  requireGeneratedDuringRequest(result.generatedAt, startedAt);
  return result;
}

export async function predictSyntheticPriority(input: z.infer<typeof priorityFeatures>) {
  const startedAt = Date.now();
  const result = await call('priority', priorityResponse, priorityFeatures.parse(input));
  if (result.features.category !== input.category || result.features.severity !== input.severity ||
      result.features.people !== input.people || result.features.competing !== input.competing) {
    throw new ServiceUnavailableError('Model result could not be matched to the request.');
  }
  requireGeneratedDuringRequest(result.generatedAt, startedAt);
  return result;
}

export type GroundModelPhoto = { position: number; sha256: string | null; jpeg: string | null };
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const photoResult = z.object({
  position: z.number().int().min(1).max(5), sha256: digest.nullable(),
  status: z.enum(['classified', 'not_classified', 'no_image', 'unreadable']),
  condition: z.string().max(80).optional(), score: z.number().min(0).max(1).optional(),
  topPrompt: z.string().max(200).optional(), reason: z.string().max(160).optional(),
  quality: z.enum(['poor','acceptable']).optional(), problems: z.array(z.string().max(100)).max(8).optional()
}).strict().refine(photo => photo.status !== 'classified' || (photo.condition && photo.score !== undefined && photo.quality));
const groundResponse = validationResponse.extend({
  textGeneratedAt:z.string().datetime({offset:true}),
  combinedObservations:z.array(z.object({condition:z.string().max(80),mentionedInText:z.boolean(),
    photoPositions:z.array(z.number().int().min(1).max(5)).max(5)}).strict()).max(12),
  schemaVersion: z.literal('ground-model-1/v1'), images: z.array(photoResult).max(5),
  imageModel: model.extend({sha256: digest.nullable(), prompts:z.string().min(1)}),
  textObservations: z.array(z.string().max(80)).max(12),
  consistency: z.enum(['CONSISTENT','PARTIALLY_CORROBORATED','INCONSISTENT','INSUFFICIENT_EVIDENCE','IMAGE_UNAVAILABLE','MANUAL_REVIEW_REQUIRED']),
  explanation: z.string().max(400), needsHumanReview:z.literal(true),
  limitations:z.array(z.string().max(250)).max(10)
}).strict();

export async function assessSyntheticGround(input: {description: string; photos: GroundModelPhoto[]}) {
  const startedAt = Date.now();
  const description = input.description
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, match => match.length >= 7 ? '[email]' : '[mail]')
    .replace(/(?<!\w)\+?\d(?:[ .()\-]*\d){9,14}(?!\w)/g, '[number]');
  const photos = input.photos.map(({ position, sha256, jpeg }) => ({ position, sha256, jpeg }));
  const result = await call('ground', groundResponse, { description, photos });
  if (result.features.description !== description || result.images.length !== photos.length ||
      result.images.some((photo, i) => photo.position !== photos[i].position || photo.sha256 !== photos[i].sha256)) {
    throw new ServiceUnavailableError('Model results did not match the submitted evidence.');
  }
  requireGeneratedDuringRequest(result.generatedAt, startedAt);
  requireGeneratedDuringRequest(result.textGeneratedAt, startedAt);
  return result;
}

const issuedAt = z.string().datetime({ offset: true });
const sourceEvidence = z.object({
  name: z.string().min(1).max(80), validAt: issuedAt, fetchedAt: issuedAt.nullable(),
  kind: z.literal('forecast'), rain_mm: z.number().min(0).max(500),
  wind_kmh: z.number().min(0).max(400), temp_c: z.number().min(-60).max(60)
}).strict();
export function weatherSourceDeadline(sources: Pick<z.infer<typeof sourceEvidence>, 'validAt' | 'fetchedAt'>[], asOf: Date) {
  const hourMs = 3600_000;
  const times = sources.flatMap(source => [Date.parse(source.validAt), Date.parse(source.fetchedAt ?? '')]);
  if (!times.length || times.some(time => !Number.isFinite(time) || time > asOf.getTime() || time + hourMs <= asOf.getTime())) {
    return null;
  }
  return new Date(Math.min(...times) + hourMs);
}
const areaResponse = z.object({
  version: z.string().max(64), dataMode: z.enum(['SIMULATED', 'PROVIDER_FORECAST_PREVIEW']),
  asOf: issuedAt, areaRisk: z.enum(['UNAVAILABLE', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  sourceEvidence: z.array(sourceEvidence).max(2),
  acceptedReportsUsed: z.number().int().min(0).max(250),
  estimatedWeather: z.object({
    rain_mm: z.number(), wind_kmh: z.number(), temp_c: z.number(),
    evidenceStrength: z.enum(['LIMITED', 'MULTIPLE_SOURCES_AGREE']),
    rainClass: z.enum(['none', 'light', 'moderate', 'heavy']).optional(),
    adjustedByReports: z.boolean().optional(),
    conflicts: z.array(z.string().max(40)).max(3)
  }).nullable(),
  limitations: z.array(z.string().max(250)).max(10),
  notes: z.array(z.string().max(250)).max(10).optional(),
  providerStates: z.array(z.object({
    name: z.string().max(80), status: z.enum(['FETCHED', 'CACHED', 'UNAVAILABLE'])
  }).strict()).max(2).optional()
});

export async function assessModelArea(body: {
  latitude: number; longitude: number; asOf: string; kind: 'forecast'; radiusKm: number;
  reports: { reportId: string; latitude: number; longitude: number; observedAt: string;
    label: 'likely_genuine'; reviewedAccepted: true; groundData: string[] }[];
}) {
  const aliases = new Map<string, string>();
  const reports = body.reports.map(({ reportId, latitude, longitude, observedAt, label, reviewedAccepted, groundData }) => {
    const alias = aliases.get(reportId) ?? `report-${aliases.size + 1}`;
    aliases.set(reportId, alias);
    return { reportId: alias, latitude, longitude, observedAt, label, reviewedAccepted, groundData };
  });
  const result = await call('area', areaResponse, { latitude: body.latitude, longitude: body.longitude, asOf: body.asOf,
    kind: body.kind, radiusKm: body.radiusKm, reports });
  if (Date.parse(result.asOf) !== Date.parse(body.asOf) || result.acceptedReportsUsed !== body.reports.length) {
    throw new ServiceUnavailableError('The area model did not return a matching evidence snapshot.');
  }
  if (result.estimatedWeather && !weatherSourceDeadline(result.sourceEvidence, new Date(body.asOf))) {
    throw new ServiceUnavailableError('The area model did not identify current source evidence.');
  }
  return result;
}

const sosResponse = z.object({
  incidentId: z.string().uuid(), advisoryOnly: z.literal(true), dataMode: z.literal('SIMULATED'),
  priority: z.enum(['HIGH', 'CRITICAL']), initialPriority: z.enum(['HIGH', 'CRITICAL']),
  version: z.string().max(30), reasons: z.array(z.string().max(240)).max(15),
  candidates: z.array(z.object({ teamId: z.string().uuid(), etaSeconds: z.number().int().positive(),
    reasons: z.array(z.string().max(240)).max(8).optional()
  })).max(3)
});

export async function assessModelSos(body: Record<string, unknown>) {
  const result = await call('sos', sosResponse, body);
  if (result.incidentId !== body.incidentId || result.initialPriority !== body.initialPriority ||
      (body.initialPriority === 'CRITICAL' && result.priority !== 'CRITICAL')) {
    throw new ServiceUnavailableError('The SOS advisory did not match its incident.');
  }
  return result;
}

const modelRoutePath = z.object({ path: z.array(z.string().max(32)).min(1).max(10), distanceKm: z.number().nonnegative() });
export async function evaluateRouteExercise(body: { start: string; goal: string; blocked: [string, string][]; asOf: string; evidenceAt: string }) {
  const result = await call('routeExercise', z.object({
    chosen: z.enum(['none', 'rl', 'a_star']), reason: z.string().max(200), dataMode: z.literal('SIMULATED'),
    experimental: z.literal(true), policyVersion: z.enum(['tabular-q-route-v1', 'tabular-q-route-v2']),
    graphVersion: z.literal('five-node-demo-v1'), rlRoute: modelRoutePath.nullable(),
    baselineMethod: z.literal('a_star'),
    baseline: z.discriminatedUnion('found', [modelRoutePath.extend({ found: z.literal(true) }), z.object({ found: z.literal(false) })])
  }), body);
  const blocked = new Set(body.blocked.map(edge => [...edge].sort().join('/')));
  const paths = [result.rlRoute?.path, result.baseline.found ? result.baseline.path : undefined].filter(path => path !== undefined);
  const evidenceAge = Date.parse(body.asOf) - Date.parse(body.evidenceAt);
  const fresh = evidenceAge >= 0 && evidenceAge <= 15 * 60_000;
  if ((!fresh && result.chosen !== 'none') ||
      (result.chosen === 'none' && (result.baseline.found || result.rlRoute)) ||
      (result.chosen === 'rl' && (!result.rlRoute || !result.baseline.found ||
        result.rlRoute.distanceKm > result.baseline.distanceKm)) ||
      (result.chosen === 'a_star' && !result.baseline.found) ||
      paths.some(path => path[0] !== body.start || path.at(-1) !== body.goal || new Set(path).size !== path.length ||
        path.slice(1).some((node, index) => blocked.has([path[index], node].sort().join('/'))))) {
    throw new ServiceUnavailableError('The simulation returned a mismatched route.');
  }
  return result;
}

import { z } from 'zod';
import { ServiceUnavailableError } from '../utils/errors.js';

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
export const validationFeatures = z.object({ description: z.string().trim().min(1).max(2000) }).strict();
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

async function call<T>(path: string, schema: z.ZodType<T>, input?: unknown): Promise<T> {
  const origin = process.env.RESQ_AI_ORIGIN;
  const sharedKey = process.env.RESQ_AI_SHARED_KEY;
  if (!enabled() || (!origin || !/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(origin)) || !sharedKey || sharedKey.length < 32) {
    throw new ServiceUnavailableError('The local trained-model service is unavailable.');
  }
  try {
    const response = await fetch(origin + path, {
      method: input === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${sharedKey}`, 'Content-Type': 'application/json' },
      body: input === undefined ? undefined : JSON.stringify(input),
      signal: AbortSignal.timeout(3500),
      redirect: 'error'
    });
    if (!response.ok) throw new Error('Model service call failed');
    return schema.parse(await response.json());
  } catch {
    throw new ServiceUnavailableError('The local model service did not return a valid result.');
  }
}

export async function facultyModelStatus() {
  const checkedAt = new Date().toISOString();
  try {
    return { ...await call('/v1/health', healthResponse), checkedAt };
  } catch {
    return {
      status: 'UNAVAILABLE' as const, checkedAt,
      reason: enabled() && process.env.RESQ_AI_ORIGIN ? 'MODEL_SERVICE_UNAVAILABLE' : 'MODEL_SERVICE_UNCONFIGURED'
    };
  }
}

export async function validateSyntheticReport(input: z.infer<typeof validationFeatures>) {
  const result = await call('/v1/validation', validationResponse, input);
  if (result.features.description !== input.description) throw new ServiceUnavailableError('Model result could not be matched to the request.');
  return result;
}

export async function predictSyntheticPriority(input: z.infer<typeof priorityFeatures>) {
  const result = await call('/v1/priority', priorityResponse, input);
  if (result.features.category !== input.category || result.features.severity !== input.severity ||
      result.features.people !== input.people || result.features.competing !== input.competing) {
    throw new ServiceUnavailableError('Model result could not be matched to the request.');
  }
  return result;
}

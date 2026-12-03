import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { communicationEnabled } from './communication.service.js';
import { ServiceUnavailableError, ValidationError } from '../utils/errors.js';

export const categories = ['PROPERTY', 'LIVELIHOOD', 'OTHER'] as const;
export const documentKey = z.string().regex(/^[A-Z][A-Z0-9_]{0,9}$/);
const scheme = z.object({
  label: z.string().trim().min(1).max(100),
  fields: z.array(z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{0,29}$/),
    label: z.string().trim().min(1).max(80), required: z.boolean().default(false),
    format: z.enum(['TEXT', 'REFERENCE']), maxLength: z.number().int().min(1).max(200)
  }).strict()).max(12).default([]),
  documents: z.array(z.object({ key: documentKey, label: z.string().trim().min(1).max(80),
    format: z.enum(['IMAGE', 'TEXT', 'PDF']), required: z.boolean().default(false), restricted: z.boolean().default(true)
  }).strict()).max(10).default([])
}).strict().refine(value => new Set(value.fields.map(field => field.key)).size === value.fields.length &&
  new Set(value.documents.map(document => document.key)).size === value.documents.length);
const policySchema = z.object({
  version: z.string().regex(/^[A-Za-z0-9._-]{1,64}$/),
  currency: z.string().regex(/^[A-Z]{3}$/),
  maxApprovedMinor: z.number().int().positive().max(2_000_000_000),
  maxAppeals: z.number().int().min(1).max(3).default(1),
  appealDays: z.number().int().min(1).max(365).default(30),
  retentionDays: z.number().int().min(1).max(3650).default(90),
  scheme: scheme.optional(),
  categories: z.array(z.enum(categories)).nonempty().default([...categories]),
  areas: z.array(z.object({
    key: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
    label: z.string().trim().min(1).max(100),
    south: z.number().min(-90).max(90), north: z.number().min(-90).max(90),
    west: z.number().min(-180).max(180), east: z.number().min(-180).max(180)
  }).strict().refine(a => a.south < a.north && a.west < a.east)).min(1).max(100)
}).strict().refine(p => new Set(p.areas.map(a => a.key)).size === p.areas.length);

export function operationalCasePolicy() {
  let parsed: unknown;
  try { parsed = JSON.parse(process.env.RESQ_CASE_POLICY ?? 'null'); } catch { /* invalid deployment config */ }
  const result = policySchema.safeParse(parsed);
  if (!result.success || !/^[a-f0-9]{64}$/i.test(process.env.RESQ_CASE_EVIDENCE_KEY ?? '') || !communicationEnabled()) {
    throw new ServiceUnavailableError('Private case intake is unavailable.');
  }
  return result.data;
}
export type CasePolicy = ReturnType<typeof operationalCasePolicy>;

export function validateSchemeFields(policy: CasePolicy, values: Record<string, string> = {}) {
  const fields = new Map(policy.scheme?.fields.map(field => [field.key, field]));
  for (const [key, value] of Object.entries(values)) {
    const field = fields.get(key);
    if (!field || value.length > field.maxLength || /\p{Cc}/u.test(value) ||
        (field.format === 'REFERENCE' && !/^[A-Za-z0-9][A-Za-z0-9._ /-]*$/.test(value))) {
      throw new ValidationError('Check the configured scheme fields.');
    }
  }
  if ([...fields.values()].some(field => field.required && !Object.hasOwn(values, field.key))) {
    throw new ValidationError('Complete all required scheme fields.');
  }
}

export function schemeDocumentCategory(document: NonNullable<CasePolicy['scheme']>['documents'][number]) {
  const prefix = document.restricted ? 'P' : 'S';
  return `${prefix}_${document.key}_${document.format === 'IMAGE' ? 'PHOTO' : document.format}`;
}

export function locateCase(policy: CasePolicy, latitude: number, longitude: number) {
  const areas = policy.areas.filter(a => latitude >= a.south && latitude <= a.north &&
    longitude >= a.west && longitude <= a.east);
  if (areas.length !== 1) throw new ValidationError('Choose a location within one supported service area.');
  return areas[0].key;
}

export function caseDigest(value: unknown) {
  return createHmac('sha256', Buffer.from(process.env.RESQ_CASE_EVIDENCE_KEY!, 'hex'))
    .update(JSON.stringify(value)).digest('hex');
}

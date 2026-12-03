import { z } from 'zod';
import { categories, documentKey } from './operationalCasePolicy.js';
import { maximumPhotoBase64Length, validateGroundPhotos } from './groundReportEvidence.js';
import { ValidationError } from '../utils/errors.js';

export const id = z.string().uuid();
const time = z.string().datetime({ offset: true }).refine(v => Date.parse(v) <= Date.now(),
  'Date and time must be in the past.');
const text = (max = 1000) => z.string().trim().min(1).max(max);
const photo = z.string().min(1).max(maximumPhotoBase64Length);
const consent = z.literal(true);
const location = z.object({
  latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
  label: text(200), provenance: z.enum(['REPORTED_PIN', 'REPORTED_COORDINATES', 'DEVICE_GPS']),
  capturedAt: time.optional(), accuracyMeters: z.number().positive().max(10000).optional()
}).strict().refine(place => place.provenance === 'DEVICE_GPS' ? Boolean(place.capturedAt)
  : place.capturedAt === undefined && place.accuracyMeters === undefined, 'Provide location provenance for device coordinates.');
const missing = z.object({
  name: text(150), age: z.number().int().min(0).max(130), gender: text(80).optional(),
  physicalDescription: text(), clothing: text(300), distinguishingMarks: text(300).optional(),
  location, lastSeenAt: time, circumstances: text(), reporterContact: text(200), relationship: text(100),
  incidentContext: text(300).optional(), vulnerable: z.boolean(), contactAuthorized: consent, locationAuthorized: consent, declaration: consent
}).strict();
const minorUnits = z.number().int().min(0).max(2_000_000_000);
const compensation = z.object({
  applicantName: text(150), applicantContact: text(200), propertyReference: text(150), propertyDetails: text(),
  disasterType: text(150), incidentReference: text(150), category: z.enum(categories), location,
  description: text(), estimateMinor: minorUnits.optional(), locationAuthorized: consent, declaration: consent,
  schemeFields: z.record(z.string().regex(/^[a-z][a-z0-9_]{0,29}$/), text(200))
    .refine(fields => Object.keys(fields).length <= 12).transform(fields => Object.fromEntries(
      Object.entries(fields).sort(([left], [right]) => left.localeCompare(right)))).optional()
}).strict();
export const intake = z.discriminatedUnion('kind', [
  z.object({ requestId: id, kind: z.literal('MISSING_PERSON'), details: missing, photo }).strict(),
  z.object({ requestId: id, kind: z.literal('COMPENSATION'), details: compensation, photo: photo.optional() }).strict()
]);
export const sightingInput = z.object({
  requestId: id, description: text(), seenAt: time, location, locationAuthorized: consent, declaration: consent, photo: photo.optional()
}).strict();
export const evidenceInput = z.discriminatedUnion('mediaType', [
  z.object({ mediaType: z.literal('application/pdf'), requestId: id, content: z.string().min(1).max(819200),
    documentKey }).strict(),
  z.object({ mediaType: z.literal('image/jpeg'), requestId: id, content: photo, documentKey: documentKey.optional() }).strict(),
  z.object({ mediaType: z.literal('text/plain'), requestId: id, content: text(8192)
    .refine(v => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)), documentKey: documentKey.optional() }).strict()
]);
export const actionInput = z.object({
  requestId: id, revision: z.number().int().positive(), action: z.string().regex(/^[A-Z_]{3,32}$/),
  reason: text(), subjectId: id.optional(), evidenceIds: z.array(id).max(12).optional(),
  documentKeys: z.array(documentKey).min(1).max(10).optional(),
  amountMinor: minorUnits.positive().optional(), eligibility: z.enum(['ELIGIBLE', 'INELIGIBLE']).optional(),
  checklist: z.object({ identity: z.boolean(), disaster: z.boolean(), damage: z.boolean() }).strict().optional(),
  authorityReference: text(160).optional(), verifiedContact: z.literal(true).optional(),
  pdfSourceConfirmed: z.literal(true).optional()
}).strict();

export async function sanitizedPhoto(input: string) {
  const [photo] = await validateGroundPhotos([input]);
  return photo.jpegBase64;
}

export function parseCase<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new ValidationError('Check the private case fields.', parsed.error.issues.map(issue =>
    ({ field: issue.path.join('.'), message: issue.message })));
  return parsed.data;
}

import { z } from 'zod';
import {
  IncidentType,
  SeverityLevel,
  LocationSource,
  IncidentStatus
} from '@prisma/client';

export const MAX_SYNC_BATCH_SIZE = 50;

export const syncReportItemSchema = z.object({
  id: z.string().uuid({ message: 'id must be a valid UUID' }).optional(),
  clientSubmissionId: z.string().min(1, { message: 'clientSubmissionId must not be empty' }).optional(),
  incidentType: z.nativeEnum(IncidentType, {
    errorMap: () => ({ message: `incidentType must be one of: ${Object.values(IncidentType).join(', ')}` })
  }).optional(),
  description: z.string().max(2000, { message: 'description must not exceed 2000 characters' }).optional(),
  latitude: z.number()
    .min(-90, { message: 'latitude must be between -90 and 90' })
    .max(90, { message: 'latitude must be between -90 and 90' }).nullable()
    .optional(),
  longitude: z.number()
    .min(-180, { message: 'longitude must be between -180 and 180' })
    .max(180, { message: 'longitude must be between -180 and 180' }).nullable()
    .optional(),
  locationAccuracyMeters: z.number().finite().nonnegative().optional(),
  severity: z.nativeEnum(SeverityLevel, {
    errorMap: () => ({ message: `severity must be one of: ${Object.values(SeverityLevel).join(', ')}` })
  }).optional(),
  createdAt: z.string()
    .refine((val) => !isNaN(Date.parse(val)), { message: 'createdAt must be a valid ISO 8601 timestamp' })
    .optional(),
  locationCapturedAt: z.string()
    .refine((val) => !isNaN(Date.parse(val)), { message: 'locationCapturedAt must be a valid ISO 8601 timestamp' })
    .nullable()
    .optional(),
  locationSource: z.nativeEnum(LocationSource, {
    errorMap: () => ({ message: `locationSource must be one of: ${Object.values(LocationSource).join(', ')}` })
  }).optional(),
  photoReference: z.string().max(500)
    .refine(val => !val || (!val.includes('..') && !val.startsWith('/') && !val.includes('\\')), {
      message: 'photoReference must not contain directory traversal characters or absolute paths'
    })
    .nullable()
    .optional(),
  reportKind: z.enum(['STANDARD', 'QUICK_SOS']).optional(),
  clientSyncId: z.string().max(100).nullable().optional(),
  status: z.nativeEnum(IncidentStatus, {
    errorMap: () => ({ message: `status must be one of: ${Object.values(IncidentStatus).join(', ')}` })
  }).optional(),
  reason: z.string().max(500, { message: 'reason must not exceed 500 characters' }).optional()
})
  .strict({ message: 'Unknown or server-controlled fields are not allowed in sync item' })
  .refine(data => data.id || data.clientSubmissionId, {
    message: 'Either id or clientSubmissionId must be provided',
    path: ['id']
  });

export const syncBatchSchema = z.object({
  reports: z.array(syncReportItemSchema, {
    required_error: 'reports array is required',
    invalid_type_error: 'reports must be an array'
  }).max(MAX_SYNC_BATCH_SIZE, {
    message: `Batch size exceeds maximum limit of ${MAX_SYNC_BATCH_SIZE} reports`
  })
}).strict();

export type SyncReportItemInput = z.infer<typeof syncReportItemSchema>;
export type SyncBatchInput = z.infer<typeof syncBatchSchema>;

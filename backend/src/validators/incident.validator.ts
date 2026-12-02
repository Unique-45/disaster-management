import { z } from 'zod';
import {
  IncidentType,
  SeverityLevel,
  LocationSource,
  IncidentStatus
} from '@prisma/client';

export const createReportSchema = z.object({
  id: z.string().uuid({ message: 'id must be a valid UUID' }).optional(),
  clientSubmissionId: z.string()
    .min(1, { message: 'clientSubmissionId must not be empty' })
    .refine(value => [...value].length <= 191, {
      message: 'clientSubmissionId must not exceed 191 Unicode code points'
    })
    .optional(),
  incidentType: z.nativeEnum(IncidentType, {
    errorMap: () => ({ message: `incidentType must be one of: ${Object.values(IncidentType).join(', ')}` })
  }),
  description: z.string().min(1, { message: 'description is required' }).max(2000, { message: 'description must not exceed 2000 characters' }),
  latitude: z.number({ required_error: 'latitude is required' })
    .min(-90, { message: 'latitude must be between -90 and 90' })
    .max(90, { message: 'latitude must be between -90 and 90' }).nullable(),
  longitude: z.number({ required_error: 'longitude is required' })
    .min(-180, { message: 'longitude must be between -180 and 180' })
    .max(180, { message: 'longitude must be between -180 and 180' }).nullable(),
  locationAccuracyMeters: z.number().finite().nonnegative().optional(),
  severity: z.nativeEnum(SeverityLevel, {
    errorMap: () => ({ message: `severity must be one of: ${Object.values(SeverityLevel).join(', ')}` })
  }).default(SeverityLevel.UNKNOWN),
  createdAt: z.string({ required_error: 'createdAt is required' })
    .refine((val) => !isNaN(Date.parse(val)), { message: 'createdAt must be a valid ISO 8601 timestamp' }),
  locationCapturedAt: z.string()
    .refine((val) => !isNaN(Date.parse(val)), { message: 'locationCapturedAt must be a valid ISO 8601 timestamp' })
    .nullable()
    .optional(),
  locationSource: z.nativeEnum(LocationSource, {
    errorMap: () => ({ message: `locationSource must be one of: ${Object.values(LocationSource).join(', ')}` })
  }).optional(),
  photoReference: z.string()
    .refine(value => [...value].length <= 191, {
      message: 'photoReference must not exceed 191 Unicode code points'
    })
    .refine(val => !val || (!val.includes('..') && !val.startsWith('/') && !val.includes('\\')), {
      message: 'photoReference must not contain directory traversal characters or absolute paths'
    })
    .nullable()
    .optional(),
  reportKind: z.enum(['STANDARD', 'QUICK_SOS']).optional(),
  clientSyncId: z.string().max(100).nullable().optional()
})
  .strict({ message: 'Unknown or server-controlled fields are not allowed in report submission' })
  .refine(data => data.id || data.clientSubmissionId, {
    message: 'Either id or clientSubmissionId must be provided',
    path: ['id']
  }).refine(data => data.locationSource === LocationSource.LOCATION_UNAVAILABLE
    ? data.latitude === null && data.longitude === null && !data.locationCapturedAt && data.locationAccuracyMeters === undefined
    : data.latitude !== null && data.longitude !== null, {
    message: 'Provide both coordinates or explicitly mark location unavailable', path: ['locationSource']
  }).refine(data => !(data.latitude === 0 && data.longitude === 0), {
    message: 'Default (0, 0) coordinates are not allowed; capture a real location or mark location unavailable',
    path: ['latitude']
  });

export const listReportsQuerySchema = z.object({
  status: z.nativeEnum(IncidentStatus).optional(),
  incidentType: z.nativeEnum(IncidentType).optional(),
  severity: z.nativeEnum(SeverityLevel).optional(),
  since: z.string()
    .refine((val) => !isNaN(Date.parse(val)), { message: 'since must be a valid ISO 8601 timestamp' })
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().uuid().optional(),
  includeLocations: z.enum(['true', 'false']).optional()
});

export const createReportResponseSchema = z.object({
  reportId: z.string().uuid(),
  clientSubmissionId: z.string().min(1).optional(),
  committed: z.literal(true).optional(),
  incident_id: z.string().uuid(),
  status: z.nativeEnum(IncidentStatus),
  receivedAt: z.string().datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value))),
  duplicate: z.boolean()
}).strict().refine(data => data.reportId === data.incident_id, {
  message: 'Report identifiers must match',
  path: ['incident_id']
});

export type CreateReportInput = z.infer<typeof createReportSchema>;
export type ListReportsQuery = z.infer<typeof listReportsQuerySchema>;

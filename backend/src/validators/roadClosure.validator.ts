import { z } from 'zod';
import { RoadConditionStatus, VerificationStatus } from '@prisma/client';

export const createRoadClosureSchema = z.object({
  id: z.string().uuid({ message: 'id must be a valid UUID' }).optional(),
  description: z.string().min(1, { message: 'description is required' }).max(2000),
  latitude: z.number({ required_error: 'latitude is required' })
    .min(-90, { message: 'latitude must be between -90 and 90' })
    .max(90, { message: 'latitude must be between -90 and 90' }),
  longitude: z.number({ required_error: 'longitude is required' })
    .min(-180, { message: 'longitude must be between -180 and 180' })
    .max(180, { message: 'longitude must be between -180 and 180' }),
  source: z.string().min(1, { message: 'source is required' }).max(200),
  reportedAt: z.string({ required_error: 'reportedAt is required' })
    .refine((val) => !isNaN(Date.parse(val)), { message: 'reportedAt must be a valid ISO 8601 timestamp' }),
  expiresAt: z.string()
    .refine((val) => !isNaN(Date.parse(val)), { message: 'expiresAt must be a valid ISO 8601 timestamp' })
    .nullable()
    .optional(),
  verificationStatus: z.nativeEnum(VerificationStatus).optional()
}).strict({ message: 'Unknown fields are not allowed in road closure submission' });

export const listRoadClosuresQuerySchema = z.object({
  status: z.nativeEnum(RoadConditionStatus).default(RoadConditionStatus.ACTIVE),
  verificationStatus: z.nativeEnum(VerificationStatus).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().uuid().optional()
});

export const updateRoadClosureStatusSchema = z.object({
  status: z.nativeEnum(RoadConditionStatus, {
    errorMap: () => ({ message: `status must be one of: ${Object.values(RoadConditionStatus).join(', ')}` })
  }),
  verificationStatus: z.nativeEnum(VerificationStatus).optional()
}).strict();

export type CreateRoadClosureInput = z.infer<typeof createRoadClosureSchema>;
export type ListRoadClosuresQuery = z.infer<typeof listRoadClosuresQuerySchema>;
export type UpdateRoadClosureStatusInput = z.infer<typeof updateRoadClosureStatusSchema>;

import { z } from 'zod';
import { AssistanceType, AssistanceOfferStatus } from '@prisma/client';

export const createAssistanceOfferSchema = z.object({
  id: z.string().uuid({ message: 'id must be a valid UUID' }).optional(),
  incidentId: z.string().uuid({ message: 'incidentId must be a valid UUID' }).optional(),
  nearbyNotificationId: z.string().uuid().optional(),
  assistanceType: z.nativeEnum(AssistanceType, {
    errorMap: () => ({ message: `assistanceType must be one of: ${Object.values(AssistanceType).join(', ')}` })
  }),
  message: z.string().max(2000, { message: 'message must not exceed 2000 characters' }).optional(),
  expiresAt: z.string()
    .refine((val) => !isNaN(Date.parse(val)), { message: 'expiresAt must be a valid ISO 8601 timestamp' })
    .nullable()
    .optional()
}).strict();

export const listAssistanceOffersQuerySchema = z.object({
  incidentId: z.string().uuid().optional(),
  status: z.nativeEnum(AssistanceOfferStatus).optional(),
  mine: z.enum(['true', 'false']).transform(value => value === 'true').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().uuid().optional()
});

export const updateAssistanceOfferStatusSchema = z.object({
  status: z.nativeEnum(AssistanceOfferStatus, {
    errorMap: () => ({ message: `status must be one of: ${Object.values(AssistanceOfferStatus).join(', ')}` })
  })
}).strict();

export type CreateAssistanceOfferInput = z.infer<typeof createAssistanceOfferSchema>;
export type ListAssistanceOffersQuery = z.infer<typeof listAssistanceOffersQuerySchema>;
export type UpdateAssistanceOfferStatusInput = z.infer<typeof updateAssistanceOfferStatusSchema>;

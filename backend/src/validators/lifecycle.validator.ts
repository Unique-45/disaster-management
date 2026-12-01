import { z } from 'zod';
import { IncidentStatus, VerificationStatus } from '@prisma/client';

export const updateIncidentStatusSchema = z.object({
  status: z.nativeEnum(IncidentStatus, {
    errorMap: () => ({ message: `status must be one of: ${Object.values(IncidentStatus).join(', ')}` })
  }),
  reason: z.string().max(1000, { message: 'reason must not exceed 1000 characters' }).optional(),
  recommendation: z.object({
    assignmentId: z.string().uuid(),
    completedAt: z.string().datetime({ offset: true })
  }).strict().optional(),
  verificationStatus: z.nativeEnum(VerificationStatus, {
    errorMap: () => ({ message: `verificationStatus must be one of: ${Object.values(VerificationStatus).join(', ')}` })
  }).optional()
}).strict({ message: 'Unknown fields are not allowed in status update request' });

export type UpdateIncidentStatusInput = z.infer<typeof updateIncidentStatusSchema>;

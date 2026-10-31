import { z } from 'zod';
import { RescueTeamType, RescueAssignmentStatus } from '@prisma/client';

export const createRescueTeamSchema = z.object({
  id: z.string().uuid({ message: 'id must be a valid UUID' }).optional(),
  name: z.string().min(1, { message: 'name is required' }).max(100),
  teamType: z.nativeEnum(RescueTeamType, {
    errorMap: () => ({ message: `teamType must be one of: ${Object.values(RescueTeamType).join(', ')}` })
  }),
  isActive: z.boolean().default(true)
}).strict();

export const listRescueTeamsQuerySchema = z.object({
  teamType: z.nativeEnum(RescueTeamType).optional(),
  isActive: z.enum(['true', 'false']).transform(val => val === 'true').optional()
});

export const createRescueAssignmentSchema = z.object({
  id: z.string().uuid({ message: 'id must be a valid UUID' }).optional(),
  incidentId: z.string().uuid({ message: 'incidentId must be a valid UUID' }).optional(),
  rescueTeamId: z.string().uuid({ message: 'rescueTeamId must be a valid UUID' }),
  notes: z.string().max(2000).optional()
}).strict();

export const listRescueAssignmentsQuerySchema = z.object({
  incidentId: z.string().uuid().optional(),
  rescueTeamId: z.string().uuid().optional(),
  status: z.nativeEnum(RescueAssignmentStatus).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().uuid().optional()
});

export const updateRescueAssignmentStatusSchema = z.object({
  status: z.nativeEnum(RescueAssignmentStatus, {
    errorMap: () => ({ message: `status must be one of: ${Object.values(RescueAssignmentStatus).join(', ')}` })
  }),
  notes: z.string().max(2000).optional()
}).strict();

export type CreateRescueTeamInput = z.infer<typeof createRescueTeamSchema>;
export type ListRescueTeamsQuery = z.infer<typeof listRescueTeamsQuerySchema>;
export type CreateRescueAssignmentInput = z.infer<typeof createRescueAssignmentSchema>;
export type ListRescueAssignmentsQuery = z.infer<typeof listRescueAssignmentsQuerySchema>;
export type UpdateRescueAssignmentStatusInput = z.infer<typeof updateRescueAssignmentStatusSchema>;

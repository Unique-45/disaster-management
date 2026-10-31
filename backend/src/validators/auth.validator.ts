import { z } from 'zod';

export const loginSchema = z.object({
  userId: z.string().uuid({ message: 'userId must be a valid UUID' })
}).strict({ message: 'Unknown fields are not allowed in auth request' });

export type LoginInput = z.infer<typeof loginSchema>;

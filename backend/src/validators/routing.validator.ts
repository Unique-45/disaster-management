import { z } from 'zod';

export const routeCoordinateSchema = z.object({
  latitude: z.number({ required_error: 'latitude is required' })
    .min(-90, { message: 'latitude must be between -90 and 90' })
    .max(90, { message: 'latitude must be between -90 and 90' }),
  longitude: z.number({ required_error: 'longitude is required' })
    .min(-180, { message: 'longitude must be between -180 and 180' })
    .max(180, { message: 'longitude must be between -180 and 180' })
}).strict();

export const calculateRouteRequestSchema = z.object({
  start: routeCoordinateSchema,
  destination: routeCoordinateSchema,
  avoidRoadClosureIds: z.array(z.string().min(1)).optional(),
  algorithm: z.string().optional()
}).strict({ message: 'Unknown fields are not allowed in route request' });

export type CalculateRouteRequestInput = z.infer<typeof calculateRouteRequestSchema>;

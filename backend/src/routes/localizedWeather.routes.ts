import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { optionalAuthenticate, requireAuth, authorize } from '../middleware/authenticate.js';
import { localizedWeatherEnabled, localizedWeatherRead } from '../services/localizedWeather.service.js';
import { AppError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const point = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).strict();

export function createLocalizedWeatherRouter(prisma?: PrismaClient) {
  const router = Router();
  const usage = new Map<string, { end: number; count: number }>();
  router.post('/weather/local-intelligence', optionalAuthenticate, requireAuth, authorize('CITIZEN'), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!localizedWeatherEnabled()) throw new ServiceUnavailableError('Localized weather intelligence is not configured.');
    const input = point.safeParse(req.body);
    if (!input.success) throw new ValidationError('Valid latitude and longitude are required.');
    const now = Date.now();
    const owner = req.user!.id;
    for (const [key, value] of usage) {
      if (value.end > now) break;
      usage.delete(key);
    }
    const used = usage.get(owner);
    if ((used?.count ?? 0) >= 12 || (!used && usage.size >= 2048)) {
      throw new AppError(429, 'LOCAL_WEATHER_RATE_LIMIT', 'Localized weather requests are temporarily limited.');
    }
    if (used) used.count++;
    else usage.set(owner, { end: now + 60_000, count: 1 });
    const data = await localizedWeatherRead(prisma ?? getPrismaClient(), input.data, new Date(now));
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  return router;
}

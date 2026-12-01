import { Router } from 'express';
import type { ReadinessCheck } from '../db/readiness.js';
import { ServiceUnavailableError } from '../utils/errors.js';

export function createHealthRouter(checkReadiness: ReadinessCheck) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      success: true,
      data: { status: 'ok' },
      requestId: res.locals.requestId
    });
  });

  router.get('/ready', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    let ready: boolean;
    try {
      ready = await checkReadiness();
    } catch {
      ready = false;
    }

    if (!ready) {
      throw new ServiceUnavailableError();
    }

    res.json({
      success: true,
      data: { status: 'ready' },
      requestId: res.locals.requestId
    });
  });

  return router;
}

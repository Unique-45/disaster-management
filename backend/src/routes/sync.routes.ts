import { Router } from 'express';
import { SyncController } from '../controllers/sync.controller.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import type { SyncService } from '../services/sync.service.js';

export function createSyncRouter(service?: SyncService): Router {
  const router = Router();
  const controller = new SyncController(service);

  // Canonical contract per docs/OFFLINE_SYNC.md and Member2_Backend_README.md
  router.post('/sync/reports', optionalAuthenticate, requireAuth, authorize('CITIZEN', 'OPERATOR', 'ADMIN'), controller.syncReports);

  // Convenience aliases for backward compatibility and integration flexibility
  router.post('/reports/sync', optionalAuthenticate, requireAuth, authorize('CITIZEN', 'OPERATOR', 'ADMIN'), controller.syncReports);
  router.post('/sync', optionalAuthenticate, requireAuth, authorize('CITIZEN', 'OPERATOR', 'ADMIN'), controller.syncReports);

  return router;
}

export const syncRouter = createSyncRouter();

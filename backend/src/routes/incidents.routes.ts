import { Router } from 'express';
import { IncidentController } from '../controllers/incident.controller.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import type { IncidentService } from '../services/incident.service.js';

export function createIncidentsRouter(service?: IncidentService): Router {
  const router = Router();
  const controller = new IncidentController(service);

  // Canonical contract per docs/API.md
  router.post('/reports', optionalAuthenticate, requireAuth, authorize('CITIZEN'), controller.createReport);
  router.get('/reports', optionalAuthenticate, requireAuth, controller.listReports);
  router.get('/reports/:id', optionalAuthenticate, requireAuth, controller.getReportById);
  router.patch('/reports/:id/status', optionalAuthenticate, requireAuth, controller.updateStatus);
  router.get('/reports/:id/history', optionalAuthenticate, requireAuth, controller.getHistory);

  // Convenience aliases for /api/incidents
  router.post('/incidents', optionalAuthenticate, requireAuth, authorize('CITIZEN'), controller.createReport);
  router.get('/incidents', optionalAuthenticate, requireAuth, controller.listReports);
  router.get('/incidents/:id', optionalAuthenticate, requireAuth, controller.getReportById);
  router.patch('/incidents/:id/status', optionalAuthenticate, requireAuth, controller.updateStatus);
  router.get('/incidents/:id/history', optionalAuthenticate, requireAuth, controller.getHistory);

  // Flutter mobile-app compatibility aliases (/api/emergencies per ApiPaths)
  router.post('/emergencies', optionalAuthenticate, requireAuth, authorize('CITIZEN'), controller.createReport);
  router.get('/emergencies', optionalAuthenticate, requireAuth, controller.listReports);
  router.get('/emergencies/:id', optionalAuthenticate, requireAuth, controller.getReportById);
  router.patch('/emergencies/:id/status', optionalAuthenticate, requireAuth, controller.updateStatus);
  router.get('/emergencies/:id/history', optionalAuthenticate, requireAuth, controller.getHistory);
  router.post('/emergencies/:id/photo', optionalAuthenticate, requireAuth, authorize('CITIZEN'), controller.attachPhoto);
  router.get('/emergencies/:id/photo', optionalAuthenticate, requireAuth, controller.readPhoto);

  for (const path of ['/reports/:id/followups', '/incidents/:id/followups', '/emergencies/:id/followups']) {
    router.post(path, optionalAuthenticate, requireAuth, authorize('CITIZEN'), controller.addFollowup);
    router.get(path, optionalAuthenticate, requireAuth, authorize('CITIZEN', 'ADMIN', 'OPERATOR'), controller.listFollowups);
  }

  return router;
}

export const incidentsRouter = createIncidentsRouter();

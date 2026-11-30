import { Router } from 'express';
import { IncidentController } from '../controllers/incident.controller.js';
import { optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import type { IncidentService } from '../services/incident.service.js';

export function createIncidentsRouter(service?: IncidentService): Router {
  const router = Router();
  const controller = new IncidentController(service);

  // Canonical contract per docs/API.md
  router.post('/reports', optionalAuthenticate, controller.createReport);
  router.get('/reports', optionalAuthenticate, controller.listReports);
  router.get('/reports/:id', optionalAuthenticate, controller.getReportById);
  router.patch('/reports/:id/status', optionalAuthenticate, requireAuth, controller.updateStatus);
  router.get('/reports/:id/history', optionalAuthenticate, requireAuth, controller.getHistory);

  // Convenience aliases for /api/incidents
  router.post('/incidents', optionalAuthenticate, controller.createReport);
  router.get('/incidents', optionalAuthenticate, controller.listReports);
  router.get('/incidents/:id', optionalAuthenticate, controller.getReportById);
  router.patch('/incidents/:id/status', optionalAuthenticate, requireAuth, controller.updateStatus);
  router.get('/incidents/:id/history', optionalAuthenticate, requireAuth, controller.getHistory);

  // Flutter mobile-app compatibility aliases (/api/emergencies per ApiPaths)
  router.post('/emergencies', optionalAuthenticate, controller.createReport);
  router.get('/emergencies', optionalAuthenticate, controller.listReports);
  router.get('/emergencies/:id', optionalAuthenticate, controller.getReportById);
  router.patch('/emergencies/:id/status', optionalAuthenticate, requireAuth, controller.updateStatus);
  router.get('/emergencies/:id/history', optionalAuthenticate, requireAuth, controller.getHistory);

  return router;
}

export const incidentsRouter = createIncidentsRouter();

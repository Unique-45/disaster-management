import { Router } from 'express';
import { AssistanceController } from '../controllers/assistance.controller.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import type { AssistanceService } from '../services/assistance.service.js';

export function createAssistanceRouter(service?: AssistanceService): Router {
  const router = Router();
  const controller = new AssistanceController(service);

  // Canonical endpoints per docs/API.md section 4.7
  router.post('/assistance-offers', optionalAuthenticate, requireAuth, controller.createOffer);
  router.get('/assistance-offers', optionalAuthenticate, requireAuth, authorize('ADMIN'), controller.listOffers);
  router.get('/assistance-offers/:id', optionalAuthenticate, requireAuth, authorize('ADMIN'), controller.getOfferById);
  router.patch('/assistance-offers/:id/status', optionalAuthenticate, requireAuth, controller.updateStatus);

  // Nested incident assistance endpoints (/api/reports/:id/assistance & /api/incidents/:id/assistance)
  router.post('/reports/:id/assistance', optionalAuthenticate, requireAuth, controller.createOffer);
  router.get('/reports/:id/assistance', optionalAuthenticate, requireAuth, authorize('ADMIN'), controller.listOffers);
  router.post('/incidents/:id/assistance', optionalAuthenticate, requireAuth, controller.createOffer);
  router.get('/incidents/:id/assistance', optionalAuthenticate, requireAuth, authorize('ADMIN'), controller.listOffers);

  // Mobile app compatibility aliases (/api/emergencies/:id/assistance & /api/emergencies/:id/assistance-offers)
  router.post('/emergencies/:id/assistance', optionalAuthenticate, requireAuth, controller.createOffer);
  router.get('/emergencies/:id/assistance', optionalAuthenticate, requireAuth, authorize('ADMIN'), controller.listOffers);
  router.post('/emergencies/:id/assistance-offers', optionalAuthenticate, requireAuth, controller.createOffer);
  router.get('/emergencies/:id/assistance-offers', optionalAuthenticate, requireAuth, authorize('ADMIN'), controller.listOffers);

  return router;
}

export const assistanceRouter = createAssistanceRouter();

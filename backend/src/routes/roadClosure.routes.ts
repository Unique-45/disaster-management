import { Router } from 'express';
import { RoadClosureController } from '../controllers/roadClosure.controller.js';
import { optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import type { RoadClosureService } from '../services/roadClosure.service.js';

export function createRoadClosureRouter(service?: RoadClosureService): Router {
  const router = Router();
  const controller = new RoadClosureController(service);

  // Canonical endpoints per docs/API.md
  router.post('/road-closures', optionalAuthenticate, controller.createClosure);
  router.get('/road-closures', controller.listClosures);
  router.get('/road-closures/:id', controller.getClosureById);
  router.patch('/road-closures/:id/status', optionalAuthenticate, requireAuth, controller.updateStatus);

  // Alias endpoints for /api/road-conditions
  router.post('/road-conditions', optionalAuthenticate, controller.createClosure);
  router.get('/road-conditions', controller.listClosures);
  router.get('/road-conditions/:id', controller.getClosureById);
  router.patch('/road-conditions/:id/status', optionalAuthenticate, requireAuth, controller.updateStatus);

  return router;
}

export const roadClosureRouter = createRoadClosureRouter();

import { Router } from 'express';
import { RoutingController } from '../controllers/routing.controller.js';
import { optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import type { RoutingService } from '../services/routing.service.js';

export function createRoutingRouter(service?: RoutingService): Router {
  const router = Router();
  const controller = new RoutingController(service);

  // Canonical contract per docs/ROUTING_CONTRACT.md § Proposed request & docs/API.md §4.9
  router.post('/routes', optionalAuthenticate, requireAuth, controller.calculateRoute);

  // Compatibility aliases
  router.post('/route', optionalAuthenticate, requireAuth, controller.calculateRoute);

  return router;
}

export const routingRouter = createRoutingRouter();

import { Router } from 'express';
import { RescueAssignmentController } from '../controllers/rescueAssignment.controller.js';
import { optionalAuthenticate, requireAuth, authorize } from '../middleware/authenticate.js';
import { UserRole } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import { assignedRouteInput } from '../integrations/routing/assignedRouteContract.js';
import { assignedRouteHistory, recommendAssignedRoute } from '../services/assignedRoute.service.js';
import { ValidationError } from '../utils/errors.js';
import type { RescueAssignmentService } from '../services/rescueAssignment.service.js';

export function createRescueAssignmentRouter(service?: RescueAssignmentService): Router {
  const router = Router();
  const controller = new RescueAssignmentController(service);

  const operational = [optionalAuthenticate, requireAuth, authorize(UserRole.ADMIN, UserRole.OPERATOR, UserRole.RESPONDER)];

  // Rescue Teams
  router.get('/rescue-teams', optionalAuthenticate, requireAuth, authorize(UserRole.ADMIN, UserRole.OPERATOR), controller.listTeams);
  router.post(
    '/rescue-teams',
    optionalAuthenticate,
    requireAuth,
    authorize(UserRole.ADMIN),
    controller.createTeam
  );

  // Rescue Assignments
  router.post(
    '/rescue-assignments',
    optionalAuthenticate,
    requireAuth,
    authorize(UserRole.ADMIN, UserRole.OPERATOR),
    controller.createAssignment
  );
  router.get('/rescue-assignments', ...operational, controller.listAssignments);
  router.get('/rescue-assignments/:id', ...operational, controller.getAssignmentById);
  router.post('/rescue-assignments/:id/route', optionalAuthenticate, requireAuth, authorize(UserRole.RESPONDER),
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const id = req.params.id;
      const input = assignedRouteInput.safeParse(req.body);
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id) || !input.success) {
        throw new ValidationError('Supply an assignment and a current device position with reported accuracy.');
      }
      const data = await recommendAssignedRoute(req.app.locals.prismaClient ?? getPrismaClient(), id,
        req.user!, input.data);
      res.json({ success: true, data, requestId: res.locals.requestId });
    });
  router.get('/rescue-assignments/:id/route/history', optionalAuthenticate, requireAuth, authorize(UserRole.RESPONDER),
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const id = req.params.id;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) {
        throw new ValidationError('Supply a valid assignment.');
      }
      const data = await assignedRouteHistory(req.app.locals.prismaClient ?? getPrismaClient(), id, req.user!);
      res.json({ success: true, data, requestId: res.locals.requestId });
    });
  router.patch(
    '/rescue-assignments/:id/status',
    optionalAuthenticate,
    requireAuth,
    controller.updateStatus
  );

  // Nested incident endpoints
  router.post(
    '/reports/:id/assignments',
    optionalAuthenticate,
    requireAuth,
    authorize(UserRole.ADMIN, UserRole.OPERATOR),
    controller.createAssignment
  );
  router.get('/reports/:id/assignments', ...operational, controller.listAssignments);

  router.post(
    '/incidents/:id/assignments',
    optionalAuthenticate,
    requireAuth,
    authorize(UserRole.ADMIN, UserRole.OPERATOR),
    controller.createAssignment
  );
  router.get('/incidents/:id/assignments', ...operational, controller.listAssignments);

  return router;
}

export const rescueAssignmentRouter = createRescueAssignmentRouter();

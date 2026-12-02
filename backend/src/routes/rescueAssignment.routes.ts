import { Router } from 'express';
import { RescueAssignmentController } from '../controllers/rescueAssignment.controller.js';
import { optionalAuthenticate, requireAuth, authorize } from '../middleware/authenticate.js';
import { UserRole } from '@prisma/client';
import type { RescueAssignmentService } from '../services/rescueAssignment.service.js';

export function createRescueAssignmentRouter(service?: RescueAssignmentService): Router {
  const router = Router();
  const controller = new RescueAssignmentController(service);

  const operational = [optionalAuthenticate, requireAuth, authorize(UserRole.ADMIN, UserRole.OPERATOR, UserRole.RESPONDER)];

  // Rescue Teams
  router.get('/rescue-teams/me', optionalAuthenticate, requireAuth, authorize(UserRole.RESPONDER), controller.getMyTeam);
  router.patch('/rescue-teams/me/availability', optionalAuthenticate, requireAuth, authorize(UserRole.RESPONDER), controller.updateMyAvailability);
  router.post('/rescue-teams/me/location', optionalAuthenticate, requireAuth, authorize(UserRole.RESPONDER), controller.updateMyLocation);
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

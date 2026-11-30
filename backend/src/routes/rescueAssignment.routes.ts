import { Router } from 'express';
import { RescueAssignmentController } from '../controllers/rescueAssignment.controller.js';
import { optionalAuthenticate, requireAuth, authorize } from '../middleware/authenticate.js';
import { UserRole } from '@prisma/client';
import type { RescueAssignmentService } from '../services/rescueAssignment.service.js';

export function createRescueAssignmentRouter(service?: RescueAssignmentService): Router {
  const router = Router();
  const controller = new RescueAssignmentController(service);

  // Rescue Teams
  router.get('/rescue-teams', controller.listTeams);
  router.post(
    '/rescue-teams',
    optionalAuthenticate,
    requireAuth,
    authorize(UserRole.ADMIN, UserRole.OPERATOR),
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
  router.get('/rescue-assignments', optionalAuthenticate, controller.listAssignments);
  router.get('/rescue-assignments/:id', optionalAuthenticate, controller.getAssignmentById);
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
  router.get('/reports/:id/assignments', optionalAuthenticate, controller.listAssignments);

  router.post(
    '/incidents/:id/assignments',
    optionalAuthenticate,
    requireAuth,
    authorize(UserRole.ADMIN, UserRole.OPERATOR),
    controller.createAssignment
  );
  router.get('/incidents/:id/assignments', optionalAuthenticate, controller.listAssignments);

  return router;
}

export const rescueAssignmentRouter = createRescueAssignmentRouter();

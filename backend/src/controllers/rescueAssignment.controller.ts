import type { RequestHandler } from 'express';
import { z } from 'zod';
import { RescueAssignmentService } from '../services/rescueAssignment.service.js';
import {
  createRescueTeamSchema,
  listRescueTeamsQuerySchema,
  createRescueAssignmentSchema,
  listRescueAssignmentsQuerySchema,
  updateRescueAssignmentStatusSchema
} from '../validators/rescueAssignment.validator.js';
import { ValidationError, UnauthorizedError } from '../utils/errors.js';

export class RescueAssignmentController {
  private service: RescueAssignmentService;

  constructor(service?: RescueAssignmentService) {
    this.service = service ?? new RescueAssignmentService();
  }

  createTeam: RequestHandler = async (req, res, next) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required to create rescue teams');
      }

      const parseResult = createRescueTeamSchema.safeParse(req.body);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Validation failed for rescue team', details);
      }

      const team = await this.service.createTeam(parseResult.data, req.user);

      res.status(201).json({
        success: true,
        data: team,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  listTeams: RequestHandler = async (req, res, next) => {
    try {
      const parseResult = listRescueTeamsQuerySchema.safeParse(req.query);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Invalid query parameters', details);
      }

      const teams = await this.service.listTeams(parseResult.data, req.user);

      res.status(200).json({
        success: true,
        data: { items: teams },
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  createAssignment: RequestHandler = async (req, res, next) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required to create rescue assignment');
      }

      const incidentIdParam = req.params.id || req.body.incidentId;
      const incidentId = Array.isArray(incidentIdParam) ? incidentIdParam[0] : incidentIdParam;

      if (!incidentId) {
        throw new ValidationError('incidentId is required to assign a rescue team');
      }

      const parseResult = createRescueAssignmentSchema.safeParse(req.body);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Validation failed for rescue assignment', details);
      }

      const result = await this.service.createAssignment(
        incidentId,
        parseResult.data,
        req.user,
        res.locals.requestId
      );

      res.status(201).json({
        success: true,
        data: result,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  getAssignmentById: RequestHandler = async (req, res, next) => {
    try {
      const idParam = req.params.id;
      const id = Array.isArray(idParam) ? idParam[0] : idParam;
      if (!id) {
        throw new ValidationError('Assignment ID is required');
      }

      const result = await this.service.getAssignmentById(id, req.user);

      res.status(200).json({
        success: true,
        data: result,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  listAssignments: RequestHandler = async (req, res, next) => {
    try {
      const incidentIdParam = req.params.id;
      const incidentId = Array.isArray(incidentIdParam) ? incidentIdParam[0] : incidentIdParam;

      const queryParams = {
        ...req.query,
        ...(incidentId ? { incidentId } : {})
      };

      const parseResult = listRescueAssignmentsQuerySchema.safeParse(queryParams);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Invalid query parameters', details);
      }

      const result = await this.service.listAssignments(parseResult.data, req.user);

      res.status(200).json({
        success: true,
        data: result,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  updateStatus: RequestHandler = async (req, res, next) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required to update assignment status');
      }

      const idParam = req.params.id;
      const id = Array.isArray(idParam) ? idParam[0] : idParam;
      if (!id) {
        throw new ValidationError('Assignment ID is required');
      }

      const parseResult = updateRescueAssignmentStatusSchema.safeParse(req.body);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Invalid update parameters', details);
      }

      const result = await this.service.updateAssignmentStatus(id, parseResult.data, req.user, res.locals.requestId);

      res.status(200).json({
        success: true,
        data: result,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  getMyTeam: RequestHandler = async (req, res, next) => {
    try {
      if (!req.user) throw new UnauthorizedError('Authentication required');
      const team = await this.service.getMyTeam(req.user);
      res.json({ success: true, data: team, requestId: res.locals.requestId });
    } catch (error) {
      next(error);
    }
  };

  updateMyAvailability: RequestHandler = async (req, res, next) => {
    try {
      if (!req.user) throw new UnauthorizedError('Authentication required');
      const parsed = z.object({ availability: z.enum(['AVAILABLE', 'BUSY', 'OFF_DUTY']) }).strict().safeParse(req.body);
      if (!parsed.success) throw new ValidationError('Provide a valid availability state (AVAILABLE, BUSY, OFF_DUTY).');
      const result = await this.service.updateMyAvailability(req.user, parsed.data.availability);
      res.json({ success: true, data: result, requestId: res.locals.requestId });
    } catch (error) {
      next(error);
    }
  };

  updateMyLocation: RequestHandler = async (req, res, next) => {
    try {
      if (!req.user) throw new UnauthorizedError('Authentication required');
      const parsed = z.object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        accuracyMeters: z.number().finite().nonnegative().optional()
      }).strict().safeParse(req.body);
      if (!parsed.success) throw new ValidationError('Provide valid latitude and longitude coordinates.');
      const result = await this.service.updateMyLocation(
        req.user,
        parsed.data.latitude,
        parsed.data.longitude,
        parsed.data.accuracyMeters
      );
      res.json({ success: true, data: result, requestId: res.locals.requestId });
    } catch (error) {
      next(error);
    }
  };
}

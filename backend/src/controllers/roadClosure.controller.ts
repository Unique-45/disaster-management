import type { RequestHandler } from 'express';
import { RoadClosureService } from '../services/roadClosure.service.js';
import {
  createRoadClosureSchema,
  listRoadClosuresQuerySchema,
  updateRoadClosureStatusSchema
} from '../validators/roadClosure.validator.js';
import { ValidationError, UnauthorizedError } from '../utils/errors.js';

export class RoadClosureController {
  private service: RoadClosureService;

  constructor(service?: RoadClosureService) {
    this.service = service ?? new RoadClosureService();
  }

  createClosure: RequestHandler = async (req, res, next) => {
    try {
      const parseResult = createRoadClosureSchema.safeParse(req.body);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Validation failed for road closure', details);
      }

      const result = await this.service.createClosure(parseResult.data, req.user);

      res.status(201).json({
        success: true,
        data: result,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  listClosures: RequestHandler = async (req, res, next) => {
    try {
      const parseResult = listRoadClosuresQuerySchema.safeParse(req.query);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Invalid query parameters', details);
      }

      const result = await this.service.listClosures(parseResult.data);

      res.status(200).json({
        success: true,
        data: result,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  getClosureById: RequestHandler = async (req, res, next) => {
    try {
      const idParam = req.params.id;
      const id = Array.isArray(idParam) ? idParam[0] : idParam;
      if (!id) {
        throw new ValidationError('Closure ID is required');
      }

      const result = await this.service.getClosureById(id);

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
        throw new UnauthorizedError('Authentication required to update road closure status');
      }

      const idParam = req.params.id;
      const id = Array.isArray(idParam) ? idParam[0] : idParam;
      if (!id) {
        throw new ValidationError('Closure ID is required');
      }

      const parseResult = updateRoadClosureStatusSchema.safeParse(req.body);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Invalid update parameters', details);
      }

      const result = await this.service.updateClosureStatus(id, parseResult.data, req.user);

      res.status(200).json({
        success: true,
        data: result,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };
}

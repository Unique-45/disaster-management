import type { RequestHandler } from 'express';
import { AssistanceService } from '../services/assistance.service.js';
import {
  createAssistanceOfferSchema,
  listAssistanceOffersQuerySchema,
  updateAssistanceOfferStatusSchema
} from '../validators/assistance.validator.js';
import { ValidationError, UnauthorizedError } from '../utils/errors.js';

export class AssistanceController {
  private service: AssistanceService;

  constructor(service?: AssistanceService) {
    this.service = service ?? new AssistanceService();
  }

  createOffer: RequestHandler = async (req, res, next) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required to submit an assistance offer');
      }

      const incidentIdParam = req.params.id || req.body.incidentId;
      const incidentId = Array.isArray(incidentIdParam) ? incidentIdParam[0] : incidentIdParam;

      if (!incidentId) {
        throw new ValidationError('incidentId is required to offer assistance');
      }

      const parseResult = createAssistanceOfferSchema.safeParse(req.body);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Validation failed for assistance offer', details);
      }

      const result = await this.service.createOffer(incidentId, parseResult.data, req.user);

      res.status(201).json({
        success: true,
        data: result,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  listOffers: RequestHandler = async (req, res, next) => {
    try {
      const incidentIdParam = req.params.id;
      const incidentId = Array.isArray(incidentIdParam) ? incidentIdParam[0] : incidentIdParam;

      const queryParams = {
        ...req.query,
        ...(incidentId ? { incidentId } : {})
      };

      const parseResult = listAssistanceOffersQuerySchema.safeParse(queryParams);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Invalid query parameters', details);
      }

      const result = await this.service.listOffers(parseResult.data);

      res.status(200).json({
        success: true,
        data: result,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  getOfferById: RequestHandler = async (req, res, next) => {
    try {
      const idParam = req.params.id;
      const id = Array.isArray(idParam) ? idParam[0] : idParam;
      if (!id) {
        throw new ValidationError('Offer ID is required');
      }

      const result = await this.service.getOfferById(id);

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
        throw new UnauthorizedError('Authentication required to update assistance offer status');
      }

      const idParam = req.params.id;
      const id = Array.isArray(idParam) ? idParam[0] : idParam;
      if (!id) {
        throw new ValidationError('Offer ID is required');
      }

      const parseResult = updateAssistanceOfferStatusSchema.safeParse(req.body);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Invalid status update parameters', details);
      }

      const result = await this.service.updateOfferStatus(id, parseResult.data, req.user);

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

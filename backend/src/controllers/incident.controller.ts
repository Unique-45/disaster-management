import { z } from 'zod';
import type { RequestHandler } from 'express';
import { IncidentService } from '../services/incident.service.js';
import { createReportResponseSchema, createReportSchema, listReportsQuerySchema } from '../validators/incident.validator.js';
import { updateIncidentStatusSchema } from '../validators/lifecycle.validator.js';
import { ValidationError, UnauthorizedError } from '../utils/errors.js';
import { maximumPhotoBase64Length } from '../services/groundReportEvidence.js';

const photoInput = z.object({ imageBase64: z.string().min(1).max(maximumPhotoBase64Length) }).strict();

const followupSchema = z.object({
  submissionId: z.string().uuid(),
  message: z.string().trim().min(1).max(1000)
}).strict();

export class IncidentController {
  private service: IncidentService;

  constructor(service?: IncidentService) {
    this.service = service ?? new IncidentService();
  }

  attachPhoto: RequestHandler = async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      if (!req.user) throw new UnauthorizedError();
      const parsed = photoInput.safeParse(req.body);
      if (!parsed.success) throw new ValidationError('Provide one JPEG or PNG photograph of at most 600,000 bytes.');
      const data = await this.service.attachPhoto(String(req.params.id), parsed.data.imageBase64, req.user);
      res.status(data.duplicate ? 200 : 201).json({ success: true, data, requestId: res.locals.requestId });
    } catch (error) { next(error); }
  };

  readPhoto: RequestHandler = async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      if (!req.user) throw new UnauthorizedError();
      const data = await this.service.readPhoto(String(req.params.id), req.user);
      console.info(JSON.stringify({ event: 'incident_photo_read', actorId: req.user.id, requestId: res.locals.requestId }));
      res.json({ success: true, data, requestId: res.locals.requestId });
    } catch (error) { next(error); }
  };

  createReport: RequestHandler = async (req, res, next) => {
    try {
      const parseResult = createReportSchema.safeParse(req.body);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Validation failed for emergency report', details);
      }

      const result = await this.service.createReport(
        parseResult.data,
        req.user,
        res.locals.requestId
      );

      const response = createReportResponseSchema.safeParse(result);
      if (!response.success) {
        throw new Error('Invalid report creation response');
      }

      const statusCode = response.data.duplicate ? 200 : 201;

      res.status(statusCode).json({
        success: true,
        data: response.data,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  addFollowup: RequestHandler = async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      if (!req.user) throw new UnauthorizedError();
      const input = followupSchema.safeParse(req.body);
      if (!input.success) throw new ValidationError('Provide an update ID and 1–1000 characters of text.');
      const data = await this.service.addFollowup(String(req.params.id), input.data.submissionId, input.data.message, req.user);
      res.status(data.duplicate ? 200 : 201).json({ success: true, data, requestId: res.locals.requestId });
    } catch (error) { next(error); }
  };

  listFollowups: RequestHandler = async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      if (!req.user) throw new UnauthorizedError();
      const items = await this.service.listFollowups(String(req.params.id), req.user);
      if (req.user.role !== 'CITIZEN') {
        console.info(JSON.stringify({ event: 'report_followups_read', actorId: req.user.id, requestId: res.locals.requestId }));
      }
      res.json({ success: true, data: { items }, requestId: res.locals.requestId });
    } catch (error) { next(error); }
  };

  updateStatus: RequestHandler = async (req, res, next) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required to update incident status');
      }

      const idParam = req.params.id;
      const id = Array.isArray(idParam) ? idParam[0] : idParam;
      if (!id) {
        throw new ValidationError('Incident ID is required');
      }

      const parseResult = updateIncidentStatusSchema.safeParse(req.body);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Validation failed for status update', details);
      }

      const result = await this.service.updateIncidentStatus(
        id,
        parseResult.data,
        req.user,
        res.locals.requestId
      );

      res.status(200).json({
        success: true,
        data: result,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  getHistory: RequestHandler = async (req, res, next) => {
    try {
      const idParam = req.params.id;
      const id = Array.isArray(idParam) ? idParam[0] : idParam;
      if (!id) {
        throw new ValidationError('Incident ID is required');
      }

      const history = await this.service.getIncidentHistory(id, req.user);
      if (req.user?.role === 'ADMIN' || req.user?.role === 'OPERATOR') {
        console.info(JSON.stringify({ event: 'report_history', actorId: req.user.id, requestId: res.locals.requestId }));
      }

      res.status(200).json({
        success: true,
        data: {
          items: history
        },
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  getReportById: RequestHandler = async (req, res, next) => {
    try {
      const idParam = req.params.id;
      const id = Array.isArray(idParam) ? idParam[0] : idParam;
      if (!id) {
        throw new ValidationError('Report ID is required');
      }

      const report = await this.service.getReportById(id, req.user);
      if (req.user?.role === 'ADMIN' || req.user?.role === 'OPERATOR') {
        console.info(JSON.stringify({ event: 'report_read', actorId: req.user.id, requestId: res.locals.requestId }));
      }

      res.status(200).json({
        success: true,
        data: report,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  listReports: RequestHandler = async (req, res, next) => {
    try {
      const parseResult = listReportsQuerySchema.safeParse(req.query);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Invalid query parameters', details);
      }

      const result = await this.service.listReports(parseResult.data, req.user);
      if (req.user?.role === 'ADMIN' || req.user?.role === 'OPERATOR') {
        console.info(JSON.stringify({ event: 'report_list', actorId: req.user.id, requestId: res.locals.requestId }));
      }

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

import type { Request, Response, NextFunction } from 'express';
import { RoutingService } from '../services/routing.service.js';
import { calculateRouteRequestSchema } from '../validators/routing.validator.js';
import { ForbiddenError, ValidationError } from '../utils/errors.js';

export class RoutingController {
  private service: RoutingService;

  constructor(service?: RoutingService) {
    this.service = service ?? new RoutingService();
  }

  calculateRoute = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // 1. Account status check
      if (req.user && (req.user as any).isActive === false) {
        throw new ForbiddenError('User account is inactive or disabled');
      }

      // 2. Validate input schema
      const parseResult = calculateRouteRequestSchema.safeParse(req.body);
      if (!parseResult.success) {
        const issues = parseResult.error.issues.map((i) => ({
          field: i.path.join('.'),
          message: i.message
        }));
        throw new ValidationError('Invalid route request parameters', issues);
      }

      // 3. Delegate calculation to RoutingService
      const result = await this.service.calculateRoute(parseResult.data);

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

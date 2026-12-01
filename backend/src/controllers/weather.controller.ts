import type { Request, Response, NextFunction } from 'express';
import { WeatherAlertStatus } from '@prisma/client';
import { WeatherService } from '../services/weather.service.js';
import { ServiceUnavailableError, ValidationError } from '../utils/errors.js';

export class WeatherController {
  private service: WeatherService;

  constructor(service?: WeatherService, private readonly enabled = service !== undefined) {
    this.service = service ?? new WeatherService();
  }

  getAlerts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!this.enabled) {
        throw new ServiceUnavailableError('A live weather alert feed is unavailable.');
      }
      const { status, severity, refresh } = req.query;

      let alertStatus: WeatherAlertStatus | undefined;
      if (status) {
        const upperStatus = String(status).toUpperCase();
        if (!Object.values(WeatherAlertStatus).includes(upperStatus as WeatherAlertStatus)) {
          throw new ValidationError(
            `Invalid status query parameter. Must be one of: ${Object.values(WeatherAlertStatus).join(', ')}`
          );
        }
        alertStatus = upperStatus as WeatherAlertStatus;
      }

      const shouldRefresh = refresh === 'true' || refresh === '1';

      const data = await this.service.getAlerts({
        status: alertStatus,
        severity: severity ? String(severity) : undefined,
        refresh: shouldRefresh
      });

      res.status(200).json({
        success: true,
        data,
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };
}

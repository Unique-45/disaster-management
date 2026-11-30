import type { Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { SyncService } from '../services/sync.service.js';
import { syncBatchSchema } from '../validators/sync.validator.js';
import { ForbiddenError, ValidationError } from '../utils/errors.js';

export class SyncController {
  private service: SyncService;

  constructor(service?: SyncService) {
    this.service = service ?? new SyncService();
  }

  syncReports = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // 1. Account active check
      if (req.user && (req.user as any).isActive === false) {
        throw new ForbiddenError('User account is inactive or disabled');
      }

      // 2. Normalize batch body structure (support direct array, { reports: [...] }, or { items: [...] })
      let payload: any = req.body;
      if (Array.isArray(req.body)) {
        payload = { reports: req.body };
      } else if (req.body && typeof req.body === 'object' && Array.isArray(req.body.items) && !req.body.reports) {
        payload = { reports: req.body.items };
      }

      // 3. Validate batch structure against schema
      const parseResult = syncBatchSchema.safeParse(payload);
      if (!parseResult.success) {
        const issues = parseResult.error.issues.map((i) => ({
          field: i.path.join('.'),
          message: i.message
        }));
        throw new ValidationError('Invalid sync batch payload structure', issues);
      }

      // 4. RBAC check: Citizens are strictly forbidden from submitting status alteration batches
      const hasStatusAlteration = parseResult.data.reports.some(
        r => r.status && r.status !== 'RECEIVED'
      );
      if (hasStatusAlteration && req.user?.role === UserRole.CITIZEN) {
        throw new ForbiddenError('Citizens are not permitted to alter incident operational status via synchronization');
      }

      // 5. Delegate batch ingestion to SyncService
      const result = await this.service.syncReports(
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
}

import { IncidentStatus, SeverityLevel, UserRole, type PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import { IncidentService } from './incident.service.js';
import type { SyncBatchInput, SyncReportItemInput } from '../validators/sync.validator.js';
import { ConflictError, ForbiddenError, ValidationError } from '../utils/errors.js';
import type { AuthUser } from '../types/auth.types.js';

export type ItemSyncStatus = 'SYNCED' | 'CONFLICT' | 'REJECTED' | 'FAILED';

export interface SyncReportItemResult {
  clientSubmissionId: string;
  reportId: string | null;
  status: IncidentStatus | null;
  syncStatus: ItemSyncStatus;
  receivedAt: string | null;
  duplicate: boolean;
  error?: string | null;
}

export interface SyncBatchResult {
  processed: number;
  synced: number;
  failed: number;
  items: SyncReportItemResult[];
}

export class SyncService {
  private prisma: PrismaClient;
  private incidentService: IncidentService;

  constructor(incidentService?: IncidentService, prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? getPrismaClient();
    this.incidentService = incidentService ?? new IncidentService(this.prisma);
  }

  async syncReports(
    input: SyncBatchInput,
    user?: AuthUser,
    requestId?: string
  ): Promise<SyncBatchResult> {
    const results: SyncReportItemResult[] = [];

    // Empty batch handled gracefully: 0 processed, 0 synced, 0 failed
    if (!input.reports || input.reports.length === 0) {
      return {
        processed: 0,
        synced: 0,
        failed: 0,
        items: []
      };
    }

    for (const item of input.reports) {
      const submissionId = item.clientSubmissionId || item.id!;

      try {
        // 1. Status reconciliation check
        // If an item specifies a non-RECEIVED status transition on an existing or target incident
        if (item.status && item.status !== IncidentStatus.RECEIVED) {
          if (user?.role === UserRole.CITIZEN) {
            throw new ForbiddenError('Citizens are not permitted to change incident operational status');
          }

          // Must be an authorized responder/operator/admin updating an incident
          const updated = await this.incidentService.updateIncidentStatus(
            item.id || submissionId,
            { status: item.status, reason: item.reason },
            user!,
            requestId
          );

          results.push({
            clientSubmissionId: submissionId,
            reportId: updated.id,
            status: updated.status,
            syncStatus: 'SYNCED',
            receivedAt: updated.updatedAt,
            duplicate: false,
            error: null
          });
          continue;
        }

        // 2. Incident creation path
        // Validate that required report fields are present for report ingestion
        if (
          !item.incidentType ||
          !item.description ||
          item.latitude === undefined ||
          item.longitude === undefined ||
          !item.createdAt
        ) {
          results.push({
            clientSubmissionId: submissionId,
            reportId: null,
            status: null,
            syncStatus: 'REJECTED',
            receivedAt: null,
            duplicate: false,
            error: 'Validation failed: Missing required fields (incidentType, description, latitude, longitude, createdAt)'
          });
          continue;
        }

        // Delegate to IncidentService for transaction safety, idempotency, and conflict detection
        const reportResult = await this.incidentService.createReport(
          {
            id: item.id,
            clientSubmissionId: submissionId,
            incidentType: item.incidentType,
            description: item.description,
            latitude: item.latitude,
            longitude: item.longitude,
            severity: item.severity ?? SeverityLevel.UNKNOWN,
            createdAt: item.createdAt,
            locationCapturedAt: item.locationCapturedAt,
            locationSource: item.locationSource,
            photoReference: item.photoReference,
            clientSyncId: item.clientSyncId
          },
          user,
          requestId
        );

        results.push({
          clientSubmissionId: submissionId,
          reportId: reportResult.reportId,
          status: reportResult.status,
          syncStatus: 'SYNCED',
          receivedAt: reportResult.receivedAt,
          duplicate: reportResult.duplicate,
          error: null
        });
      } catch (error) {
        if (error instanceof ConflictError) {
          results.push({
            clientSubmissionId: submissionId,
            reportId: null,
            status: null,
            syncStatus: 'CONFLICT',
            receivedAt: null,
            duplicate: false,
            error: error.message
          });
        } else if (error instanceof ValidationError) {
          results.push({
            clientSubmissionId: submissionId,
            reportId: null,
            status: null,
            syncStatus: 'REJECTED',
            receivedAt: null,
            duplicate: false,
            error: error.message
          });
        } else if (error instanceof ForbiddenError) {
          // Propagate forbidden error if requested at batch level or mark item rejected
          results.push({
            clientSubmissionId: submissionId,
            reportId: null,
            status: null,
            syncStatus: 'REJECTED',
            receivedAt: null,
            duplicate: false,
            error: error.message
          });
        } else {
          // Database failure or unhandled exception on item
          results.push({
            clientSubmissionId: submissionId,
            reportId: null,
            status: null,
            syncStatus: 'FAILED',
            receivedAt: null,
            duplicate: false,
            error: (error as Error).message || 'Internal database processing failure'
          });
        }
      }
    }

    const syncedCount = results.filter(r => r.syncStatus === 'SYNCED').length;
    const failedCount = results.length - syncedCount;

    return {
      processed: results.length,
      synced: syncedCount,
      failed: failedCount,
      items: results
    };
  }
}

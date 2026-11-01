import type { PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type { HttpRoutingClient } from '../integrations/routing/httpRoutingClient.js';
import type { MockRoutingClient } from '../integrations/routing/mockRoutingClient.js';
import {
  type RouteRequestPayload,
  type RouteObstacleClosure,
  type RouteResult,
  RoutingTimeoutError,
  RoutingServiceUnavailableError,
  RoutingMalformedResponseError,
  RoutingServiceError
} from '../integrations/routing/routingClient.interface.js';
import { HttpRoutingClient as DefaultHttpRoutingClient } from '../integrations/routing/httpRoutingClient.js';
import type { CalculateRouteRequestInput } from '../validators/routing.validator.js';
import {
  GatewayTimeoutError,
  ServiceUnavailableError,
  BadGatewayError,
  ValidationError
} from '../utils/errors.js';
import { loadConfig } from '../config/env.js';

export type AnyRoutingClient = HttpRoutingClient | MockRoutingClient;

export class RoutingService {
  private client: AnyRoutingClient;
  private prisma: PrismaClient;

  constructor(client?: AnyRoutingClient, prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? getPrismaClient();

    if (client) {
      this.client = client;
    } else {
      const config = loadConfig();
      this.client = new DefaultHttpRoutingClient({
        baseUrl: config.routingServiceUrl,
        timeoutMs: config.routingTimeoutMs
      });
    }
  }

  setClient(client: AnyRoutingClient): void {
    this.client = client;
  }

  async calculateRoute(input: CalculateRouteRequestInput): Promise<RouteResult> {
    // 1. Resolve active closures from database if requested or avoidRoadClosureIds specified
    let closuresData: RouteObstacleClosure[] = [];

    if (input.avoidRoadClosureIds && input.avoidRoadClosureIds.length > 0) {
      try {
        const foundClosures = await this.prisma.roadClosure.findMany({
          where: {
            id: { in: input.avoidRoadClosureIds }
          }
        });

        closuresData = foundClosures.map(c => {
          const closureItem: RouteObstacleClosure = {
            id: c.id,
            latitude: c.latitude,
            longitude: c.longitude,
            description: c.description,
            source: c.source,
            status: c.status,
            verificationStatus: c.verificationStatus,
            reportedAt: c.reportedAt instanceof Date ? c.reportedAt.toISOString() : (c.reportedAt ? String(c.reportedAt) : undefined),
            expiresAt: c.expiresAt instanceof Date ? c.expiresAt.toISOString() : (c.expiresAt ? String(c.expiresAt) : undefined)
          };

          // Forward clearedAt if available (safe optional compatibility)
          if ((c as any).clearedAt) {
            closureItem.clearedAt = (c as any).clearedAt instanceof Date
              ? (c as any).clearedAt.toISOString()
              : String((c as any).clearedAt);
          }

          // Forward radiusMeters if available (safe optional compatibility)
          if (typeof (c as any).radiusMeters === 'number') {
            closureItem.radiusMeters = (c as any).radiusMeters;
          }

          // Forward locationDescription if available (safe optional compatibility)
          if ((c as any).locationDescription) {
            closureItem.locationDescription = String((c as any).locationDescription);
          }

          return closureItem;
        });
      } catch {
        // Safe database lookup fallback: forward raw IDs if database query fails
      }
    }

    // 2. Prepare payload for Member 4 Python service
    const payload: RouteRequestPayload = {
      start: input.start,
      destination: input.destination,
      avoidRoadClosureIds: input.avoidRoadClosureIds,
      closures: closuresData.length > 0 ? closuresData : undefined,
      algorithm: input.algorithm ?? 'A_STAR'
    };

    // 3. Forward to Member 4 Python service with safe error translation
    try {
      return await this.client.calculateRoute(payload);
    } catch (error) {
      if (error instanceof RoutingTimeoutError) {
        throw new GatewayTimeoutError(`Routing calculation timed out: ${error.message}`);
      }
      if (error instanceof RoutingServiceUnavailableError) {
        throw new ServiceUnavailableError(`Routing service is currently unavailable. Please try again later.`);
      }
      if (error instanceof RoutingMalformedResponseError) {
        throw new BadGatewayError(`Invalid response structure returned by routing service: ${error.message}`);
      }
      if (error instanceof RoutingServiceError) {
        throw new ValidationError(`Routing calculation failed: ${error.message}`);
      }
      throw error;
    }
  }
}

import { exerciseJurisdiction } from './jurisdiction.service.js';
import type { PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type { HttpRoutingClient } from '../integrations/routing/httpRoutingClient.js';
import type { MockRoutingClient } from '../integrations/routing/mockRoutingClient.js';
import {
  type RouteRequestPayload,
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
  private readonly needsApprovedProvider: boolean;

  constructor(client?: AnyRoutingClient, prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? getPrismaClient();

    const approvedGraphSha256 = process.env.ROUTING_APPROVED_GRAPH_SHA256;
    this.needsApprovedProvider = !client && (!process.env.ROUTING_SERVICE_URL || !/^[a-f0-9]{64}$/.test(approvedGraphSha256 ?? ''));
    if (client) {
      this.client = client;
    } else {
      const config = loadConfig();
      this.client = new DefaultHttpRoutingClient({
        baseUrl: config.routingServiceUrl,
        timeoutMs: config.routingTimeoutMs,
        approvedGraphSha256
      });
    }
  }

  setClient(client: AnyRoutingClient): void {
    this.client = client;
  }

  async calculateRoute(input: CalculateRouteRequestInput): Promise<RouteResult> {
    if (this.needsApprovedProvider && !exerciseJurisdiction()) {
      throw new ServiceUnavailableError('An approved road-network routing provider is unavailable.');
    }
    if (!exerciseJurisdiction() && input.avoidRoadClosureIds?.length) {
      throw new ServiceUnavailableError('Approved closure authority is unavailable for requested observations.');
    }
    // Resolve each requested closure before forwarding a route request.
    let closuresData: { id: string; latitude: number; longitude: number; description?: string; source?: string }[] = [];

    if (input.avoidRoadClosureIds && input.avoidRoadClosureIds.length > 0) {
      const now = new Date();
      try {
        const foundClosures = await this.prisma.roadClosure.findMany({
          where: {
            id: { in: input.avoidRoadClosureIds }
          }
        });

        const unsafe = foundClosures.some(closure =>
          closure.status !== 'ACTIVE' || closure.verificationStatus !== 'VERIFIED' ||
          !closure.expiresAt || closure.expiresAt <= now ||
          closure.updatedAt > now || now.getTime() - closure.updatedAt.getTime() >= 3_600_000
        );
        if (unsafe) throw new ValidationError('Requested road closures need current verification before a route can be calculated.');
        closuresData = foundClosures.map(c => ({
          id: c.id,
          latitude: c.latitude,
          longitude: c.longitude,
          description: c.description,
          source: c.source
        }));
      } catch (error) {
        if (error instanceof ValidationError) throw error;
        throw new ServiceUnavailableError('Requested road closure evidence is unavailable.');
      }
      if (closuresData.length !== new Set(input.avoidRoadClosureIds).size) {
        throw new ValidationError('One or more requested road closures are unknown.');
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

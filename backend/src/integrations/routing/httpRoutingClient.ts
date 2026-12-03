import { invokePrivateModel, PrivateModelTransportError } from '../privateModelTransport.js';
import { assignedRouteOutput, type AssignedRouteResult } from './assignedRouteContract.js';
import {
  type RouteRequestPayload,
  type RouteResult,
  RoutingServiceError,
  RoutingServiceUnavailableError,
  RoutingTimeoutError,
  RoutingMalformedResponseError
} from './routingClient.interface.js';

export interface HttpRoutingClientOptions {
  baseUrl: string;
  timeoutMs?: number;
  approvedGraphSha256?: string;
  privateKey?: string;
}

export class HttpRoutingClient {
  private baseUrl: string;
  private timeoutMs: number;
  private approvedGraphSha256?: string;
  private privateKey?: string;

  constructor(options: HttpRoutingClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.approvedGraphSha256 = options.approvedGraphSha256;
    this.privateKey = options.privateKey;
  }

  private async request(payload: RouteRequestPayload & { previousRevision?: string }): Promise<unknown> {
    if (this.privateKey) {
      try {
        const { start, destination, algorithm, previousRevision } = payload;
        return await invokePrivateModel('assignedRoute', {
          base: this.baseUrl, key: this.privateKey, timeoutMs: this.timeoutMs
        }, {
          start: { latitude: start.latitude, longitude: start.longitude },
          destination: { latitude: destination.latitude, longitude: destination.longitude },
          algorithm, previousRevision
        });
      } catch (error) {
        if (error instanceof PrivateModelTransportError) {
          if (error.reason === 'TIMEOUT') throw new RoutingTimeoutError();
          if (error.reason === 'INVALID_OUTPUT') throw new RoutingMalformedResponseError();
          if (error.reason === 'REJECTED') throw new RoutingServiceError('The private routing service rejected the request.');
        }
        throw new RoutingServiceUnavailableError();
      }
    }
    const url = `${this.baseUrl}/routes`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload),
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error: any) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
        throw new RoutingTimeoutError(`Routing service request timed out after ${this.timeoutMs}ms`);
      }
      throw new RoutingServiceUnavailableError(`Cannot connect to Python routing service at ${this.baseUrl}: ${error?.message || 'Connection refused'}`);
    }

    if (!response.ok) {
      if (response.status >= 500) {
        throw new RoutingServiceUnavailableError(`Python routing service error with HTTP status ${response.status}`);
      }
      throw new RoutingServiceError(`Python routing service rejected request with HTTP status ${response.status}`);
    }

    try {
      return await response.json();
    } catch {
      throw new RoutingMalformedResponseError('Python routing service returned invalid non-JSON output');
    }
  }

  async calculateAssignedRoute(payload: RouteRequestPayload & { previousRevision?: string }): Promise<AssignedRouteResult> {
    const parsed = assignedRouteOutput.safeParse(await this.request(payload));
    const now = Date.now();
    if (!parsed.success) throw new RoutingMalformedResponseError();
    const result = parsed.data;
    if (result.status === 'UNCHANGED') {
      if (result.revision !== payload.previousRevision) throw new RoutingMalformedResponseError();
      return result;
    }
    if ((result.algorithm === 'RL' && (payload.algorithm !== 'RL' || result.status !== 'ROUTE_FOUND' ||
        !result.modelVersion || !result.policyVersion || !result.policySha256 || result.fallbackReason !== null)) ||
        (result.algorithm === 'A_STAR' && !result.fallbackReason)) {
      throw new RoutingMalformedResponseError();
    }
    const evidence = result.provenance;
    if (evidence.graphSha256 !== this.approvedGraphSha256 ||
        Date.parse(evidence.validUntil) <= now || Date.parse(evidence.graphImportedAt) > now ||
        Date.parse(evidence.closureObservedAt) > now || Date.parse(evidence.closureObservedAt) <= now - 3_600_000 ||
        Math.abs(Date.parse(result.calculatedAt) - now) > 15_000) {
      throw new RoutingMalformedResponseError();
    }
    if (result.status === 'ROUTE_FOUND') {
      const gap = (a: [number, number], b: { longitude: number; latitude: number }) => {
        const radians = Math.PI / 180;
        const chord = Math.sin((a[1] - b.latitude) * radians / 2) ** 2
          + Math.cos(a[1] * radians) * Math.cos(b.latitude * radians)
            * Math.sin((a[0] - b.longitude) * radians / 2) ** 2;
        return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, chord)));
      };
      for (const route of [result, ...result.alternatives]) {
        if (gap(route.coordinates[0], payload.start) > 50 ||
            gap(route.coordinates.at(-1)!, payload.destination) > 50) throw new RoutingMalformedResponseError();
      }
    }
    return result;
  }

  async calculateRoute(payload: RouteRequestPayload): Promise<RouteResult> {
    const data = await this.request(payload) as any;
    // Support both direct route data and wrapped standard envelope { success: true, data: { ... } }
    const routeData = (data && data.success && data.data) ? data.data : data;

    // Validate essential contract fields per docs/ROUTING_CONTRACT.md & docs/API.md
    if (
      !routeData ||
      typeof routeData !== 'object' ||
      !['ROUTE_FOUND', 'NO_ROUTE_FOUND'].includes(routeData.status) ||
      !Array.isArray(routeData.coordinates) ||
      !Number.isFinite(routeData.distanceMeters) || routeData.distanceMeters < 0 ||
      typeof routeData.algorithm !== 'string' || !routeData.algorithm.trim() ||
      typeof routeData.calculatedAt !== 'string' || !Number.isFinite(Date.parse(routeData.calculatedAt)) ||
      (routeData.status === 'ROUTE_FOUND' && (routeData.coordinates.length < 2 || routeData.distanceMeters === 0)) ||
      (routeData.status === 'NO_ROUTE_FOUND' && (routeData.coordinates.length !== 0 || routeData.distanceMeters !== 0))
    ) {
      throw new RoutingMalformedResponseError('Routing service response missing required fields or invalid structure');
    }

    // Validate coordinate tuple convention [longitude, latitude]
    for (const coord of routeData.coordinates) {
      if (!Array.isArray(coord) || coord.length !== 2 || !Number.isFinite(coord[0]) || !Number.isFinite(coord[1]) ||
          Math.abs(coord[0]) > 180 || Math.abs(coord[1]) > 90) {
        throw new RoutingMalformedResponseError('Coordinate points must be [longitude, latitude] number tuples');
      }
    }

    const now = Date.now();
    const provenance = routeData.provenance;
    if (this.approvedGraphSha256 &&
        (!provenance || provenance.graphSha256 !== this.approvedGraphSha256 ||
         typeof provenance.closureSnapshotId !== 'string' || !provenance.closureSnapshotId.trim() ||
         typeof provenance.validUntil !== 'string' || !(Date.parse(provenance.validUntil) > now) ||
         Date.parse(routeData.calculatedAt) > now + 15_000 ||
         Date.parse(routeData.calculatedAt) < now - 3_600_000 ||
         (routeData.status === 'ROUTE_FOUND' &&
          (!Number.isSafeInteger(routeData.estimatedDurationSeconds) || routeData.estimatedDurationSeconds <= 0)))) {
      throw new RoutingMalformedResponseError('Fresh approved road and closure provenance is required.');
    }

    return {
      status: routeData.status,
      algorithm: routeData.algorithm,
      coordinates: routeData.coordinates,
      distanceMeters: Number(routeData.distanceMeters),
      calculatedAt: routeData.calculatedAt,
      warnings: Array.isArray(routeData.warnings) ? routeData.warnings.map(String) : [],
      ...(this.approvedGraphSha256 && {
        provenance: { graphSha256: provenance.graphSha256, closureSnapshotId: provenance.closureSnapshotId,
          validUntil: provenance.validUntil },
        estimatedDurationSeconds: routeData.status === 'ROUTE_FOUND' ? routeData.estimatedDurationSeconds : undefined
      })
    };
  }
}

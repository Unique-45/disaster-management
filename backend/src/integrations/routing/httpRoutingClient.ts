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
}

export class HttpRoutingClient {
  private baseUrl: string;
  private timeoutMs: number;
  private approvedGraphSha256?: string;

  constructor(options: HttpRoutingClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.approvedGraphSha256 = options.approvedGraphSha256;
  }

  async calculateRoute(payload: RouteRequestPayload): Promise<RouteResult> {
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

    let data: any;
    try {
      data = await response.json();
    } catch {
      throw new RoutingMalformedResponseError('Python routing service returned invalid non-JSON output');
    }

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

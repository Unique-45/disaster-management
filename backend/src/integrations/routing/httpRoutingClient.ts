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
}

export class HttpRoutingClient {
  private baseUrl: string;
  private timeoutMs: number;

  constructor(options: HttpRoutingClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.timeoutMs = options.timeoutMs ?? 5000;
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
      typeof routeData.distanceMeters !== 'number'
    ) {
      throw new RoutingMalformedResponseError('Routing service response missing required fields or invalid structure');
    }

    // Validate coordinate tuple convention [longitude, latitude]
    for (const coord of routeData.coordinates) {
      if (!Array.isArray(coord) || coord.length < 2 || typeof coord[0] !== 'number' || typeof coord[1] !== 'number') {
        throw new RoutingMalformedResponseError('Coordinate points must be [longitude, latitude] number tuples');
      }
    }

    const result: RouteResult = {
      status: routeData.status,
      algorithm: String(routeData.algorithm || 'A_STAR'),
      coordinates: routeData.coordinates,
      distanceMeters: Number(routeData.distanceMeters),
      calculatedAt: routeData.calculatedAt ? String(routeData.calculatedAt) : new Date().toISOString(),
      warnings: Array.isArray(routeData.warnings) ? routeData.warnings.map(String) : []
    };

    if (typeof routeData.estimatedDurationSeconds === 'number') {
      result.estimatedDurationSeconds = routeData.estimatedDurationSeconds;
    }

    return result;
  }
}

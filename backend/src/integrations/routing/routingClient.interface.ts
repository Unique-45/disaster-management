export interface NamedCoordinates {
  latitude: number;
  longitude: number;
}

export type RouteCoordinate = [number, number]; // [longitude, latitude] per docs/API.md

export interface RouteObstacleClosure {
  id: string;
  latitude: number;
  longitude: number;
  description?: string;
  locationDescription?: string;
  source?: string;
  status?: string;
  verificationStatus?: string;
  reportedAt?: string;
  expiresAt?: string;
  clearedAt?: string;
  radiusMeters?: number;
}

export interface RouteRequestPayload {
  start: NamedCoordinates;
  destination: NamedCoordinates;
  avoidRoadClosureIds?: string[];
  closures?: RouteObstacleClosure[];
  algorithm?: string;
}

export interface RouteResult {
  status: 'ROUTE_FOUND' | 'NO_ROUTE_FOUND';
  algorithm: string;
  coordinates: RouteCoordinate[];
  distanceMeters: number;
  estimatedDurationSeconds?: number;
  calculatedAt: string;
  warnings: string[];
}

export class RoutingServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoutingServiceError';
  }
}

export class RoutingServiceUnavailableError extends RoutingServiceError {
  constructor(message: string = 'Routing service is temporarily unavailable') {
    super(message);
    this.name = 'RoutingServiceUnavailableError';
  }
}

export class RoutingTimeoutError extends RoutingServiceError {
  constructor(message: string = 'Routing calculation timed out') {
    super(message);
    this.name = 'RoutingTimeoutError';
  }
}

export class RoutingMalformedResponseError extends RoutingServiceError {
  constructor(message: string = 'Routing service returned an invalid response structure') {
    super(message);
    this.name = 'RoutingMalformedResponseError';
  }
}

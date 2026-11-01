import type { RouteRequestPayload, RouteResult } from './routingClient.interface.js';

export class MockRoutingClient {
  private customResult?: RouteResult;
  private errorToThrow?: Error;
  public lastRequestedPayload?: RouteRequestPayload;

  constructor(customResult?: RouteResult, errorToThrow?: Error) {
    this.customResult = customResult;
    this.errorToThrow = errorToThrow;
  }

  setResult(result: RouteResult): void {
    this.customResult = result;
    this.errorToThrow = undefined;
  }

  setError(error: Error): void {
    this.errorToThrow = error;
  }

  clearError(): void {
    this.errorToThrow = undefined;
  }

  async calculateRoute(payload: RouteRequestPayload): Promise<RouteResult> {
    this.lastRequestedPayload = payload;

    if (this.errorToThrow) {
      throw this.errorToThrow;
    }

    if (this.customResult) {
      return JSON.parse(JSON.stringify(this.customResult));
    }

    // Default mock response: A* calculated route
    return {
      status: 'ROUTE_FOUND',
      algorithm: 'A_STAR',
      coordinates: [
        [payload.start.longitude, payload.start.latitude],
        [(payload.start.longitude + payload.destination.longitude) / 2, (payload.start.latitude + payload.destination.latitude) / 2],
        [payload.destination.longitude, payload.destination.latitude]
      ],
      distanceMeters: 1200,
      estimatedDurationSeconds: 72,
      calculatedAt: new Date().toISOString(),
      warnings: []
    };
  }
}

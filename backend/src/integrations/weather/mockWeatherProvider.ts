import type { WeatherProvider, RawWeatherAlert } from './weatherProvider.interface.js';

export class MockWeatherProvider implements WeatherProvider {
  public readonly name: string;
  private alerts: RawWeatherAlert[];
  private errorToThrow?: Error;

  constructor(
    name: string = 'India Meteorological Department (IMD)',
    initialAlerts: RawWeatherAlert[] = [],
    errorToThrow?: Error
  ) {
    this.name = name;
    this.alerts = [...initialAlerts];
    this.errorToThrow = errorToThrow;
  }

  setAlerts(alerts: RawWeatherAlert[]): void {
    this.alerts = [...alerts];
    this.errorToThrow = undefined;
  }

  setError(error: Error): void {
    this.errorToThrow = error;
  }

  clearError(): void {
    this.errorToThrow = undefined;
  }

  async fetchAlerts(): Promise<RawWeatherAlert[]> {
    if (this.errorToThrow) {
      throw this.errorToThrow;
    }
    return JSON.parse(JSON.stringify(this.alerts));
  }
}

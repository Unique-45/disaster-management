import {
  type WeatherProvider,
  type RawWeatherAlert,
  WeatherProviderAuthError,
  WeatherProviderTimeoutError,
  WeatherProviderRateLimitError,
  WeatherProviderNetworkError,
  WeatherProviderUnavailableError,
  WeatherProviderMalformedResponseError
} from './weatherProvider.interface.js';

export interface HttpWeatherProviderOptions {
  name?: string;
  baseUrl: string;
  apiKey?: string;
  timeoutMs?: number;
}

export class HttpWeatherProvider implements WeatherProvider {
  public readonly name: string;
  private baseUrl: string;
  private apiKey?: string;
  private timeoutMs: number;

  constructor(options: HttpWeatherProviderOptions) {
    this.name = options.name ?? 'Official Meteorological Service';
    this.baseUrl = options.baseUrl;
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs ?? 5000;
  }

  async fetchAlerts(): Promise<RawWeatherAlert[]> {
    const url = `${this.baseUrl.replace(/\/$/, '')}/alerts`;
    const headers: Record<string, string> = {
      'Accept': 'application/json',
      'User-Agent': 'DisasterManagementSystem/1.0'
    };

    if (this.apiKey) {
      headers['X-API-Key'] = this.apiKey;
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error: any) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
        throw new WeatherProviderTimeoutError(`Weather provider request timed out after ${this.timeoutMs}ms`);
      }
      throw new WeatherProviderNetworkError(`Weather provider network connection failed: ${error?.message || 'Unknown network error'}`);
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new WeatherProviderAuthError(`Provider rejected authentication with HTTP status ${response.status}`);
      }
      if (response.status === 429) {
        throw new WeatherProviderRateLimitError('Provider request rate limit exceeded');
      }
      if (response.status >= 500) {
        throw new WeatherProviderUnavailableError(`Provider service error with HTTP status ${response.status}`);
      }
      throw new WeatherProviderUnavailableError(`Provider request failed with HTTP status ${response.status}`);
    }

    let data: any;
    try {
      data = await response.json();
    } catch {
      throw new WeatherProviderMalformedResponseError('Provider returned invalid non-JSON response');
    }

    // Support both direct array and object with alerts/features property
    let rawList: any[] = [];
    if (Array.isArray(data)) {
      rawList = data;
    } else if (data && typeof data === 'object') {
      if (Array.isArray(data.alerts)) {
        rawList = data.alerts;
      } else if (Array.isArray(data.features)) {
        // GeoJSON/CAP format support
        rawList = data.features.map((f: any) => ({
          sourceAlertId: f.id || f.properties?.id,
          alertType: f.properties?.event || f.properties?.alertType || 'UNKNOWN',
          severity: f.properties?.severity || 'UNKNOWN',
          issuedAt: f.properties?.sent || f.properties?.issuedAt || f.properties?.effective,
          validFrom: f.properties?.effective || f.properties?.onset,
          expiresAt: f.properties?.expires || f.properties?.ends,
          coverage: f.properties?.areaDesc || f.properties?.coverage,
          headline: f.properties?.headline,
          description: f.properties?.description,
          sourceReference: f.properties?.instruction || f.properties?.link
        }));
      } else if (Array.isArray(data.items)) {
        rawList = data.items;
      } else {
        throw new WeatherProviderMalformedResponseError('Provider response missing alerts array or recognized format');
      }
    } else {
      throw new WeatherProviderMalformedResponseError('Provider response must be a JSON object or array');
    }

    return rawList.map((item) => ({
      sourceAlertId: String(item.sourceAlertId || item.id || ''),
      alertType: String(item.alertType || item.event || 'UNKNOWN'),
      severity: String(item.severity || 'UNKNOWN'),
      issuedAt: String(item.issuedAt || item.sent || item.effective || ''),
      validFrom: item.validFrom ? String(item.validFrom) : null,
      expiresAt: item.expiresAt ? String(item.expiresAt) : null,
      coverage: item.coverage ? String(item.coverage) : null,
      sourceReference: item.sourceReference ? String(item.sourceReference) : null,
      headline: item.headline ? String(item.headline) : null,
      description: item.description ? String(item.description) : null
    }));
  }
}

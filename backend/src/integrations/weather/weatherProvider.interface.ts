export interface RawWeatherAlert {
  sourceAlertId: string;
  alertType: string;
  severity: string;
  issuedAt: string;
  validFrom?: string | null;
  expiresAt?: string | null;
  coverage?: string | null;
  sourceReference?: string | null;
  headline?: string | null;
  description?: string | null;
}

export interface WeatherProvider {
  name: string;
  fetchAlerts(): Promise<RawWeatherAlert[]>;
}

export class WeatherProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WeatherProviderError';
  }
}

export class WeatherProviderAuthError extends WeatherProviderError {
  constructor(message: string = 'Weather provider authentication failed') {
    super(message);
    this.name = 'WeatherProviderAuthError';
  }
}

export class WeatherProviderTimeoutError extends WeatherProviderError {
  constructor(message: string = 'Weather provider request timed out') {
    super(message);
    this.name = 'WeatherProviderTimeoutError';
  }
}

export class WeatherProviderRateLimitError extends WeatherProviderError {
  constructor(message: string = 'Weather provider rate limit exceeded') {
    super(message);
    this.name = 'WeatherProviderRateLimitError';
  }
}

export class WeatherProviderNetworkError extends WeatherProviderError {
  constructor(message: string = 'Weather provider network failure') {
    super(message);
    this.name = 'WeatherProviderNetworkError';
  }
}

export class WeatherProviderUnavailableError extends WeatherProviderError {
  constructor(message: string = 'Weather provider service temporarily unavailable') {
    super(message);
    this.name = 'WeatherProviderUnavailableError';
  }
}

export class WeatherProviderMalformedResponseError extends WeatherProviderError {
  constructor(message: string = 'Weather provider returned malformed response') {
    super(message);
    this.name = 'WeatherProviderMalformedResponseError';
  }
}

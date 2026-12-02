import { Router } from 'express';
import { z } from 'zod';
import { AppError, GatewayTimeoutError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const coordinates = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180)
}).strict();

const currentFields = z.object({
  time: z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/),
  temperature_2m: z.number().nullable(),
  relative_humidity_2m: z.number().min(0).max(100).nullable(),
  precipitation: z.number().min(0).nullable(),
  rain: z.number().min(0).nullable().optional(),
  weather_code: z.number().int().nullable(),
  wind_speed_10m: z.number().min(0).nullable(),
  wind_gusts_10m: z.number().min(0).nullable().optional()
});

const hourlyFields = z.object({
  time: z.array(z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)).max(96),
  temperature_2m: z.array(z.number().nullable()).max(96),
  precipitation_probability: z.array(z.number().min(0).max(100).nullable()).max(96).optional(),
  precipitation: z.array(z.number().min(0).max(1000).nullable()).max(96).optional(),
  weather_code: z.array(z.number().int().nullable()).max(96).optional(),
  wind_speed_10m: z.array(z.number().min(0).nullable()).max(96).optional()
});

const providerResult = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  current: currentFields,
  hourly: hourlyFields.optional(),
  daily: z.object({
    time: z.array(z.string().regex(/^\d{4}-\d\d-\d\d$/)).max(3),
    weather_code: z.array(z.number().int().nullable()).max(3),
    temperature_2m_max: z.array(z.number().nullable()).max(3),
    temperature_2m_min: z.array(z.number().nullable()).max(3),
    precipitation_sum: z.array(z.number().min(0).nullable()).max(3),
    precipitation_probability_max: z.array(z.number().min(0).max(100).nullable()).max(3).optional()
  }).refine(daily => Object.values(daily).every(days => !days || days.length === daily.time.length))
});

const freshForMs = 10 * 60_000;
const keepForMs = 3 * 3600_000;

interface WeatherSample {
  source: 'Open-Meteo';
  requestedCell: { latitude: number; longitude: number };
  providerGrid: { latitude: number; longitude: number };
  retrievedAt: string;
  current: {
    validAt: string;
    temperatureC: number | null;
    humidityPercent: number | null;
    precipitationMm: number | null;
    rainMm: number | null;
    rainProbabilityPercent: number | null;
    weatherCode: number | null;
    windKmh: number | null;
    windGustsKmh: number | null;
  };
  hourly: {
    time: string;
    temperatureC: number | null;
    rainProbabilityPercent: number | null;
    precipitationMm: number | null;
    weatherCode: number | null;
    windKmh: number | null;
  }[];
  forecast: {
    day: string;
    weatherCode: number | null;
    maxC: number | null;
    minC: number | null;
    precipitationMm: number | null;
    rainProbabilityMaxPercent: number | null;
  }[];
}

async function fetchWeather(url: URL, timeoutMs: number): Promise<WeatherSample> {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(url, {
      signal,
      redirect: 'error',
      headers: { Accept: 'application/json' }
    });
    if (response.status === 429) {
      throw new AppError(503, 'WEATHER_RATE_LIMIT', 'Weather provider rate limit reached.');
    }
    if (!response.ok) throw new ServiceUnavailableError('The weather provider is unavailable.');
    const result = providerResult.safeParse(await response.json());
    if (!result.success) {
      throw new AppError(502, 'INVALID_WEATHER_RESPONSE', 'The weather provider returned invalid data.');
    }
    const { current, hourly, daily } = result.data;
    const validAt = new Date(`${current.time}Z`);
    if (!Number.isFinite(validAt.getTime()) || validAt.toISOString().slice(0, 16) !== current.time ||
        validAt.getTime() > Date.now() + 15 * 60_000 || validAt.getTime() < Date.now() - 6 * 3600_000) {
      throw new AppError(502, 'INVALID_WEATHER_RESPONSE', 'The weather provider returned an invalid timestamp.');
    }

    const currentHourPrefix = current.time.slice(0, 13);
    const startIdx = hourly ? Math.max(0, hourly.time.findIndex(t => t.slice(0, 13) >= currentHourPrefix)) : 0;
    const hourlyItems = hourly
      ? hourly.time.slice(startIdx, startIdx + 24).map((time, offset) => {
          const i = startIdx + offset;
          return {
            time: `${time}Z`,
            temperatureC: hourly.temperature_2m[i] ?? null,
            rainProbabilityPercent: hourly.precipitation_probability?.[i] ?? null,
            precipitationMm: hourly.precipitation?.[i] ?? null,
            weatherCode: hourly.weather_code?.[i] ?? null,
            windKmh: hourly.wind_speed_10m?.[i] ?? null
          };
        })
      : [];

    return {
      source: 'Open-Meteo',
      requestedCell: { latitude: Number(url.searchParams.get('latitude')), longitude: Number(url.searchParams.get('longitude')) },
      providerGrid: { latitude: result.data.latitude, longitude: result.data.longitude },
      retrievedAt: new Date().toISOString(),
      current: {
        validAt: validAt.toISOString(),
        temperatureC: current.temperature_2m,
        humidityPercent: current.relative_humidity_2m,
        precipitationMm: current.precipitation,
        rainMm: current.rain ?? current.precipitation,
        rainProbabilityPercent: hourlyItems[0]?.rainProbabilityPercent ?? null,
        weatherCode: current.weather_code,
        windKmh: current.wind_speed_10m,
        windGustsKmh: current.wind_gusts_10m ?? null
      },
      hourly: hourlyItems,
      forecast: daily.time.map((day, index) => ({
        day,
        weatherCode: daily.weather_code[index],
        minC: daily.temperature_2m_min[index],
        maxC: daily.temperature_2m_max[index],
        precipitationMm: daily.precipitation_sum[index],
        rainProbabilityMaxPercent: daily.precipitation_probability_max?.[index] ?? null
      }))
    };
  } catch (error) {
    if (signal.aborted) throw new GatewayTimeoutError('The weather provider timed out.');
    if (error instanceof AppError) throw error;
    if (error instanceof SyntaxError) {
      throw new AppError(502, 'INVALID_WEATHER_RESPONSE', 'The weather provider returned invalid data.');
    }
    throw new ServiceUnavailableError('The weather provider is unavailable.');
  }
}

export function createCurrentWeatherRouter(env: NodeJS.ProcessEnv = process.env) {
  const router = Router();
  const cache = new Map<string, { savedAt: number; sample: WeatherSample }>();
  const inFlight = new Map<string, Promise<WeatherSample>>();
  let providerRetryAt = 0;
  let endpoint: URL | undefined;
  if (env.FORECAST_PROVIDER === 'open-meteo') {
    const configured = new URL(env.FORECAST_API_URL || 'https://api.open-meteo.com/v1/forecast');
    if (configured.protocol !== 'https:' || configured.username || configured.password ||
        configured.hash || configured.search) {
      throw new Error('FORECAST_API_URL requires an HTTPS URL without credentials or query parameters');
    }
    endpoint = configured;
  }
  const timeoutMs = Number(env.FORECAST_TIMEOUT_MS ?? 5000);
  if (endpoint && (!Number.isInteger(timeoutMs) || timeoutMs < 500 || timeoutMs > 10000)) {
    throw new Error('FORECAST_TIMEOUT_MS must be between 500 and 10000');
  }

  router.post('/weather/current', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!endpoint) throw new ServiceUnavailableError('Current weather is not configured.');
    const input = coordinates.safeParse(req.body);
    if (!input.success) throw new ValidationError('Valid latitude and longitude are required.');

    const latitude = input.data.latitude.toFixed(2);
    const longitude = input.data.longitude.toFixed(2);
    const key = `${latitude},${longitude}`;
    const saved = cache.get(key);
    const age = Date.now() - (saved?.savedAt ?? 0);
    if (saved && age < freshForMs && Date.now() - Date.parse(saved.sample.current.validAt) < 6 * 3600_000) {
      const state = Date.now() - Date.parse(saved.sample.current.validAt) < freshForMs ? 'CURRENT' : 'STALE';
      res.json({ success: true, data: { ...saved.sample, state }, requestId: res.locals.requestId });
      return;
    }

    try {
      let lookup = inFlight.get(key);
      if (!lookup) {
        if (Date.now() < providerRetryAt || inFlight.size >= 8) {
          throw new AppError(503, 'WEATHER_RATE_LIMIT', 'Weather requests are temporarily limited.');
        }
        const url = new URL(endpoint);
        url.search = new URLSearchParams({
          latitude,
          longitude,
          timezone: 'GMT',
          temperature_unit: 'celsius',
          wind_speed_unit: 'kmh',
          precipitation_unit: 'mm',
          forecast_days: '3',
          current: Object.keys(currentFields.shape).filter(field => field !== 'time').join(','),
          hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m',
          daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max',
          ...(env.FORECAST_API_KEY ? { apikey: env.FORECAST_API_KEY } : {})
        }).toString();
        lookup = fetchWeather(url, timeoutMs).then(sample => {
          if (cache.size >= 256) {
            const earliest = cache.keys().next().value;
            if (earliest !== undefined) cache.delete(earliest);
          }
          cache.delete(key);
          cache.set(key, { sample, savedAt: Date.now() });
          return sample;
        }).catch((error: unknown) => {
          if (error instanceof AppError && error.code === 'WEATHER_RATE_LIMIT') {
            providerRetryAt = Date.now() + 60_000;
          }
          throw error;
        }).finally(() => inFlight.delete(key));
        inFlight.set(key, lookup);
      }

      const sample = await lookup;
      res.json({ success: true, data: { ...sample, state: Date.now() - Date.parse(sample.current.validAt) < freshForMs ? 'CURRENT' : 'STALE' }, requestId: res.locals.requestId });
    } catch (error) {
      if (!saved || age >= keepForMs || Date.now() - Date.parse(saved.sample.current.validAt) >= 6 * 3600_000 || !(error instanceof AppError)) throw error;
      res.json({ success: true, data: { ...saved.sample, state: 'STALE', failureCode: error.code }, requestId: res.locals.requestId });
    }
  });

  return router;
}

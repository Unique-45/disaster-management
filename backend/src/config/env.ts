import 'dotenv/config';
import { isIP } from 'node:net';

export function loadRegistrationConfig(env: NodeJS.ProcessEnv = process.env) {
  const requested = env.A4_PUBLIC_REGISTRATION_ENABLED === 'true';
  const encodedKey = env.A4_ABUSE_HMAC_KEY ?? '';
  const hmacKey = /^[a-f0-9]{64}$/i.test(encodedKey) ? Buffer.from(encodedKey, 'hex') : undefined;
  const proxyList = env.A4_TRUSTED_PROXIES?.trim();
  const trustedProxies = proxyList ? proxyList.split(',').map(value => value.trim()) : [];
  const validProxies = trustedProxies.every(entry => {
    const [address, prefix, extra] = entry.split('/');
    const family = isIP(address);
    return family !== 0 && !address.includes('%') && extra === undefined && (prefix === undefined ||
      (/^\d{1,3}$/.test(prefix) && Number(prefix) >= 1 && Number(prefix) <= (family === 4 ? 32 : 128)));
  });
  return { requested, hmacKey, trustedProxies: validProxies ? trustedProxies : [], validProxies };
}

export type Environment = 'development' | 'test' | 'production';

export interface AppConfig {
  port: number;
  nodeEnv: Environment;
  databaseUrl: string;
  jwtSecret: string;
  weatherApiUrl: string;
  weatherApiKey: string;
  weatherTimeoutMs: number;
  weatherStaleThresholdHours: number;
  routingServiceUrl: string;
  routingTimeoutMs: number;
}

const DEFAULT_DEV_SECRET = 'dev-secret-key-disaster-management-2026';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = env.PORT === undefined ? 3000 : Number(env.PORT);
  const nodeEnv = env.NODE_ENV ?? 'development';

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production');
  }

  const databaseUrl = env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/disaster_management';

  if (nodeEnv === 'production' && env.RESQ_LOCAL_DEMO === 'true') {
    throw new Error('RESQ_LOCAL_DEMO is unavailable in production.');
  }

  if (nodeEnv === 'production' && !env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required in production mode');
  }

  const jwtSecret = env.JWT_SECRET || DEFAULT_DEV_SECRET;

  if (nodeEnv === 'production') {
    if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET === DEFAULT_DEV_SECRET) {
      throw new Error('JWT_SECRET must be at least 32 characters long in production mode and cannot be a default development secret');
    }
  }

  const weatherApiUrl = env.WEATHER_API_URL || 'https://api.weather.gov';
  const weatherApiKey = env.WEATHER_API_KEY || '';
  const weatherTimeoutMs = env.WEATHER_TIMEOUT_MS ? Number(env.WEATHER_TIMEOUT_MS) : 5000;
  const weatherStaleThresholdHours = env.WEATHER_STALE_THRESHOLD_HOURS ? Number(env.WEATHER_STALE_THRESHOLD_HOURS) : 24;
  const routingServiceUrl = env.ROUTING_SERVICE_URL || 'http://localhost:5001';
  const routingTimeoutMs = env.ROUTING_TIMEOUT_MS ? Number(env.ROUTING_TIMEOUT_MS) : 5000;

  return {
    port,
    nodeEnv: nodeEnv as Environment,
    databaseUrl,
    jwtSecret,
    weatherApiUrl,
    weatherApiKey,
    weatherTimeoutMs,
    weatherStaleThresholdHours,
    routingServiceUrl,
    routingTimeoutMs
  };
}

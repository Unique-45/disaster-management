import {
  type PrismaClient,
  WeatherAlertStatus,
  type WeatherAlert
} from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import type { WeatherProvider, RawWeatherAlert } from '../integrations/weather/weatherProvider.interface.js';
import { MockWeatherProvider } from '../integrations/weather/mockWeatherProvider.js';
import { ServiceUnavailableError } from '../utils/errors.js';
import { loadConfig } from '../config/env.js';

export interface WeatherAlertFilter {
  status?: WeatherAlertStatus;
  severity?: string;
  refresh?: boolean;
}

export interface WeatherAlertResponseData {
  items: WeatherAlert[];
  total: number;
  lastRefreshedAt: string | null;
  feedState: 'CURRENT' | 'CACHED' | 'DEMO';
  sourceKind: 'DEMO' | 'UNVERIFIED_EXTERNAL';
}

export class WeatherService {
  private prisma: PrismaClient;
  private provider: WeatherProvider;
  private staleThresholdHours: number;
  private lastRefreshedAt: Date | null = null;
  private refreshFailed = false;

  constructor(
    provider?: WeatherProvider,
    prismaClient?: PrismaClient,
    staleThresholdHours?: number
  ) {
    this.prisma = prismaClient ?? getPrismaClient();
    this.provider = provider ?? new MockWeatherProvider();
    const config = loadConfig();
    this.staleThresholdHours = staleThresholdHours ?? config.weatherStaleThresholdHours ?? 24;
  }

  get isSimulated(): boolean { return this.provider instanceof MockWeatherProvider; }

  getProviderName(): string {
    return this.provider.name;
  }

  setProvider(provider: WeatherProvider): void {
    this.provider = provider;
  }

  /**
   * Normalizes raw severity string to canonical severity per docs/API.md
   */
  normalizeSeverity(rawSeverity: string): string {
    const s = (rawSeverity || '').trim().toUpperCase();
    if (s.includes('CRITICAL') || s.includes('EXTREME') || s.includes('RED')) {
      return 'CRITICAL';
    }
    if (s.includes('HIGH') || s.includes('SEVERE') || s.includes('ORANGE')) {
      return 'HIGH';
    }
    if (s.includes('MEDIUM') || s.includes('MODERATE') || s.includes('YELLOW')) {
      return 'MEDIUM';
    }
    if (s.includes('LOW') || s.includes('MINOR') || s.includes('GREEN')) {
      return 'LOW';
    }
    return 'UNKNOWN';
  }

  /**
   * Calculates freshness state strictly per docs/STATUS_LIFECYCLE.md §10
   */
  calculateFreshness(
    issuedAt: Date | null,
    validFrom: Date | null,
    expiresAt: Date | null,
    retrievedAt: Date,
    now: Date = new Date()
  ): WeatherAlertStatus {
    // 1. Unknown validity if issuedAt is missing or invalid
    if (!issuedAt || !Number.isFinite(issuedAt.getTime()) || issuedAt.getTime() === 0) {
      return WeatherAlertStatus.UNKNOWN;
    }

    // 2. Expired if validity period has ended
    if (expiresAt && !isNaN(expiresAt.getTime()) && now.getTime() >= expiresAt.getTime()) {
      return WeatherAlertStatus.EXPIRED;
    }

    // 3. Upcoming if alert is issued for a future validity window
    if (validFrom && !isNaN(validFrom.getTime()) && now.getTime() < validFrom.getTime()) {
      return WeatherAlertStatus.UPCOMING;
    }

    // 4. Stale if retrievedAt is older than freshness window
    const ageMs = now.getTime() - retrievedAt.getTime();
    const maxAgeMs = this.staleThresholdHours * 3600 * 1000;
    if (ageMs > maxAgeMs) {
      return WeatherAlertStatus.STALE;
    }

    // 5. Active: within validity period and confirmed fresh
    return WeatherAlertStatus.ACTIVE;
  }

  /**
   * Normalizes a raw provider alert into internal WeatherAlert model attributes
   */
  normalizeAlert(raw: RawWeatherAlert, now: Date = new Date()): {
    source: string;
    sourceAlertId: string;
    alertType: string;
    severity: string;
    issuedAt: Date;
    validFrom: Date | null;
    expiresAt: Date | null;
    coverage: string | null;
    sourceReference: string | null;
    retrievedAt: Date;
    status: WeatherAlertStatus;
  } {
    const source = this.provider.name;
    const sourceAlertId = String(raw.sourceAlertId || '').trim();

    const issuedDate = raw.issuedAt ? new Date(raw.issuedAt) : null;
    const validFromDate = raw.validFrom ? new Date(raw.validFrom) : null;
    const expiresDate = raw.expiresAt ? new Date(raw.expiresAt) : null;

    const issuedAt = (issuedDate && !isNaN(issuedDate.getTime())) ? issuedDate : new Date(0);
    const validFrom = (validFromDate && !isNaN(validFromDate.getTime())) ? validFromDate : null;
    const expiresAt = (expiresDate && !isNaN(expiresDate.getTime())) ? expiresDate : null;

    const severity = this.normalizeSeverity(raw.severity);
    const alertType = (raw.alertType || 'WEATHER_ALERT').toUpperCase().replace(/[\s-]+/g, '_');

    const status = this.calculateFreshness(
      issuedDate,
      validFrom,
      expiresAt,
      now,
      now
    );

    return {
      source,
      sourceAlertId,
      alertType,
      severity,
      issuedAt,
      validFrom,
      expiresAt,
      coverage: raw.coverage ?? (raw.headline || null),
      sourceReference: raw.sourceReference ?? null,
      retrievedAt: now,
      status
    };
  }

  /**
   * Refreshes weather alerts from external provider and caches them in database
   */
  async refreshAlerts(now: Date = new Date()): Promise<{ syncedCount: number; error?: string }> {
    let rawAlerts: RawWeatherAlert[];
    try {
      rawAlerts = await this.provider.fetchAlerts();
    } catch (error: any) {
      // Never crash or fabricate; preserve existing cached alerts
      this.refreshFailed = true;
      return {
        syncedCount: 0,
        error: error?.message || 'Weather provider unavailable'
      };
    }

    let syncedCount = 0;
    let writeFailed = false;

    for (const raw of rawAlerts) {
      if (!raw.sourceAlertId) continue;

      const normalized = this.normalizeAlert(raw, now);

      try {
        await this.prisma.weatherAlert.upsert({
          where: {
            source_sourceAlertId: {
              source: normalized.source,
              sourceAlertId: normalized.sourceAlertId
            }
          },
          create: {
            source: normalized.source,
            sourceAlertId: normalized.sourceAlertId,
            alertType: normalized.alertType,
            severity: normalized.severity,
            issuedAt: normalized.issuedAt,
            validFrom: normalized.validFrom,
            expiresAt: normalized.expiresAt,
            coverage: normalized.coverage,
            sourceReference: normalized.sourceReference,
            retrievedAt: normalized.retrievedAt,
            status: normalized.status
          },
          update: {
            alertType: normalized.alertType,
            severity: normalized.severity,
            issuedAt: normalized.issuedAt,
            validFrom: normalized.validFrom,
            expiresAt: normalized.expiresAt,
            coverage: normalized.coverage,
            sourceReference: normalized.sourceReference,
            retrievedAt: normalized.retrievedAt,
            status: normalized.status
          }
        });
        syncedCount++;
      } catch (err) {
        writeFailed = true;
      }
    }

    this.refreshFailed = writeFailed;
    if (writeFailed) return { syncedCount, error: 'Could not save weather feed' };
    this.lastRefreshedAt = now;
    return { syncedCount };
  }

  /**
   * Retrieves weather alerts with freshness recalculation and optional filtering
   */
  async getAlerts(
    filters?: WeatherAlertFilter,
    now: Date = new Date()
  ): Promise<WeatherAlertResponseData> {
    if (filters?.refresh) {
      await this.refreshAlerts(now);
    }

    const where: any = {};
    if (filters?.severity) {
      where.severity = filters.severity.toUpperCase();
    }

    const cachedAlerts = await this.prisma.weatherAlert.findMany({
      where,
      orderBy: { issuedAt: 'desc' }
    });

    // Recompute current freshness for each alert at read time
    const updatedAlerts = cachedAlerts.map((alert) => {
      const freshStatus = this.calculateFreshness(
        alert.issuedAt,
        alert.validFrom,
        alert.expiresAt,
        alert.retrievedAt,
        now
      );
      return {
        ...alert,
        status: freshStatus
      };
    });

    // Apply status filter after freshness calculation
    const filtered = filters?.status
      ? updatedAlerts.filter(a => a.status === filters.status)
      : updatedAlerts;

    if (this.refreshFailed && filtered.length === 0) {
      throw new ServiceUnavailableError('Weather alert feed could not be refreshed.');
    }

    return {
      sourceKind: this.isSimulated ? 'DEMO' : 'UNVERIFIED_EXTERNAL',
      feedState: this.refreshFailed ? 'CACHED' : this.isSimulated ? 'DEMO' : 'CURRENT',
      items: filtered,
      total: filtered.length,
      lastRefreshedAt: this.lastRefreshedAt ? this.lastRefreshedAt.toISOString() : null
    };
  }
}

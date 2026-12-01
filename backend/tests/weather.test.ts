import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { WeatherAlertStatus, type WeatherAlert } from '@prisma/client';
import { createApp } from '../src/app.js';
import { WeatherService } from '../src/services/weather.service.js';
import { MockWeatherProvider } from '../src/integrations/weather/mockWeatherProvider.js';
import { HttpWeatherProvider } from '../src/integrations/weather/httpWeatherProvider.js';
import {
  WeatherProviderAuthError,
  WeatherProviderTimeoutError,
  WeatherProviderRateLimitError,
  WeatherProviderNetworkError,
  WeatherProviderMalformedResponseError
} from '../src/integrations/weather/weatherProvider.interface.js';

function createMockWeatherPrisma() {
  const store: WeatherAlert[] = [];

  const mockPrisma: any = {
    weatherAlert: {
      findMany: async ({ where, orderBy }: any) => {
        let results = [...store];
        if (where?.severity) {
          results = results.filter(a => a.severity === where.severity);
        }
        if (where?.status) {
          results = results.filter(a => a.status === where.status);
        }
        if (orderBy?.issuedAt === 'desc') {
          results.sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime());
        }
        return results;
      },
      findUnique: async ({ where }: any) => {
        if (where.source_sourceAlertId) {
          const { source, sourceAlertId } = where.source_sourceAlertId;
          return store.find(a => a.source === source && a.sourceAlertId === sourceAlertId) || null;
        }
        return store.find(a => a.id === where.id) || null;
      },
      upsert: async ({ where, create, update }: any) => {
        const { source, sourceAlertId } = where.source_sourceAlertId;
        const index = store.findIndex(a => a.source === source && a.sourceAlertId === sourceAlertId);

        if (index >= 0) {
          const existing = store[index];
          const updated: WeatherAlert = {
            ...existing!,
            ...update,
            updatedAt: new Date()
          };
          store[index] = updated;
          return updated;
        } else {
          const created: WeatherAlert = {
            id: `alert-uuid-${store.length + 1}`,
            source: create.source,
            sourceAlertId: create.sourceAlertId,
            alertType: create.alertType,
            severity: create.severity,
            issuedAt: create.issuedAt,
            validFrom: create.validFrom ?? null,
            expiresAt: create.expiresAt ?? null,
            coverage: create.coverage ?? null,
            sourceReference: create.sourceReference ?? null,
            retrievedAt: create.retrievedAt ?? new Date(),
            status: create.status ?? WeatherAlertStatus.ACTIVE,
            createdAt: new Date(),
            updatedAt: new Date()
          };
          store.push(created);
          return created;
        }
      }
    }
  };

  return { mockPrisma, store };
}

// 1. Successful provider response
test('Weather: 1. Successful provider response returns raw alerts', async () => {
  const rawFixtures = [
    {
      sourceAlertId: 'IMD-WARN-001',
      alertType: 'FLASH_FLOOD',
      severity: 'CRITICAL',
      issuedAt: '2026-10-31T08:00:00Z',
      validFrom: '2026-10-31T08:00:00Z',
      expiresAt: '2026-11-01T20:00:00Z',
      coverage: 'Yamuna River Catchment Area',
      headline: 'Red Alert: Severe Flash Flood Warning'
    }
  ];

  const provider = new MockWeatherProvider('India Meteorological Department (IMD)', rawFixtures);
  const alerts = await provider.fetchAlerts();

  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].sourceAlertId, 'IMD-WARN-001');
  assert.equal(alerts[0].alertType, 'FLASH_FLOOD');
});

// 2. Provider authentication failure
test('Weather: 2. Provider authentication failure throws WeatherProviderAuthError', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('Unauthorized', { status: 401 });

  try {
    const provider = new HttpWeatherProvider({
      baseUrl: 'https://api.weather-service.example',
      apiKey: 'invalid-key'
    });

    await assert.rejects(
      async () => provider.fetchAlerts(),
      WeatherProviderAuthError
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// 3. Provider timeout
test('Weather: 3. Provider timeout throws WeatherProviderTimeoutError', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    const err: any = new Error('The operation was aborted');
    err.name = 'TimeoutError';
    throw err;
  };

  try {
    const provider = new HttpWeatherProvider({
      baseUrl: 'https://api.weather-service.example',
      timeoutMs: 100
    });

    await assert.rejects(
      async () => provider.fetchAlerts(),
      WeatherProviderTimeoutError
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// 4. Provider network failure
test('Weather: 4. Provider network failure throws WeatherProviderNetworkError', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new TypeError('fetch failed (ENOTFOUND)');
  };

  try {
    const provider = new HttpWeatherProvider({
      baseUrl: 'https://invalid-non-existent-domain.example'
    });

    await assert.rejects(
      async () => provider.fetchAlerts(),
      WeatherProviderNetworkError
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// 5. Provider rate limit
test('Weather: 5. Provider rate limit throws WeatherProviderRateLimitError', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('Too Many Requests', { status: 429 });

  try {
    const provider = new HttpWeatherProvider({
      baseUrl: 'https://api.weather-service.example'
    });

    await assert.rejects(
      async () => provider.fetchAlerts(),
      WeatherProviderRateLimitError
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// 6. Malformed provider response
test('Weather: 6. Malformed provider response throws WeatherProviderMalformedResponseError', async () => {
  const originalFetch = globalThis.fetch;
  // Non-JSON response
  globalThis.fetch = async () => new Response('<html>Gateway Error</html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' }
  });

  try {
    const provider = new HttpWeatherProvider({
      baseUrl: 'https://api.weather-service.example'
    });

    await assert.rejects(
      async () => provider.fetchAlerts(),
      WeatherProviderMalformedResponseError
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// 7. Successful alert normalization
test('Weather: 7. Successful alert normalization maps provider fields accurately', () => {
  const service = new WeatherService();
  const raw = {
    sourceAlertId: 'IMD-DELHI-007',
    alertType: 'Heavy Rainfall',
    severity: 'Red Warning (Extreme)',
    issuedAt: '2026-10-31T06:00:00Z',
    validFrom: '2026-10-31T06:00:00Z',
    expiresAt: '2026-11-01T18:00:00Z',
    coverage: 'East Delhi & Noida Sector 15',
    sourceReference: 'https://mausam.imd.gov.in/bulletin-007'
  };

  const normalized = service.normalizeAlert(raw, new Date('2026-10-31T12:00:00Z'));

  assert.equal(normalized.sourceAlertId, 'IMD-DELHI-007');
  assert.equal(normalized.alertType, 'HEAVY_RAINFALL');
  assert.equal(normalized.severity, 'CRITICAL');
  assert.equal(normalized.status, WeatherAlertStatus.ACTIVE);
  assert.equal(normalized.coverage, 'East Delhi & Noida Sector 15');
});

// 8. Invalid timestamp handling
test('Weather: 8. Invalid timestamp handling defaults status to UNKNOWN', () => {
  const service = new WeatherService();
  const raw = {
    sourceAlertId: 'BAD-TIME-001',
    alertType: 'WIND',
    severity: 'HIGH',
    issuedAt: 'not-a-valid-date'
  };

  const normalized = service.normalizeAlert(raw);
  assert.equal(normalized.status, WeatherAlertStatus.UNKNOWN);
});

// 9. Duplicate alert prevention
test('Weather: 9. Duplicate alert prevention via unique source and sourceAlertId', async () => {
  const { mockPrisma, store } = createMockWeatherPrisma();
  const raw = [
    {
      sourceAlertId: 'ALERT-DUP-01',
      alertType: 'FLOOD',
      severity: 'HIGH',
      issuedAt: '2026-10-31T10:00:00Z',
      expiresAt: '2026-11-02T10:00:00Z'
    }
  ];

  const provider = new MockWeatherProvider('IMD', raw);
  const service = new WeatherService(provider, mockPrisma);

  // Sync twice
  await service.refreshAlerts(new Date('2026-10-31T11:00:00Z'));
  assert.equal(store.length, 1);

  await service.refreshAlerts(new Date('2026-10-31T11:30:00Z'));
  assert.equal(store.length, 1, 'Store must still contain exactly 1 record after repeated refresh');
});

// 10. Existing alert update
test('Weather: 10. Existing alert update refreshes metadata without creating duplicate', async () => {
  const { mockPrisma, store } = createMockWeatherPrisma();
  const provider = new MockWeatherProvider('IMD', [
    {
      sourceAlertId: 'ALERT-UPD-01',
      alertType: 'FLOOD',
      severity: 'MEDIUM',
      issuedAt: '2026-10-31T10:00:00Z',
      coverage: 'Initial area'
    }
  ]);
  const service = new WeatherService(provider, mockPrisma);

  await service.refreshAlerts(new Date('2026-10-31T11:00:00Z'));
  assert.equal(store[0].severity, 'MEDIUM');
  assert.equal(store[0].coverage, 'Initial area');

  // Provider escalates severity and updates coverage
  provider.setAlerts([
    {
      sourceAlertId: 'ALERT-UPD-01',
      alertType: 'FLOOD',
      severity: 'CRITICAL',
      issuedAt: '2026-10-31T10:00:00Z',
      coverage: 'Expanded evacuation zone'
    }
  ]);

  await service.refreshAlerts(new Date('2026-10-31T12:00:00Z'));
  assert.equal(store.length, 1);
  assert.equal(store[0].severity, 'CRITICAL');
  assert.equal(store[0].coverage, 'Expanded evacuation zone');
});

// 11. Freshness status calculation
test('Weather: 11. Freshness status calculation: ACTIVE when within validity window', () => {
  const service = new WeatherService(undefined, undefined, 24);
  const now = new Date('2026-10-31T12:00:00Z');
  const issuedAt = new Date('2026-10-31T10:00:00Z');
  const validFrom = new Date('2026-10-31T10:00:00Z');
  const expiresAt = new Date('2026-10-31T18:00:00Z');
  const retrievedAt = new Date('2026-10-31T11:30:00Z');

  const status = service.calculateFreshness(issuedAt, validFrom, expiresAt, retrievedAt, now);
  assert.equal(status, WeatherAlertStatus.ACTIVE);
});

// 12. Expired alert handling
test('Weather: 12. Expired alert handling: status becomes EXPIRED after validity period ends', () => {
  const service = new WeatherService();
  const now = new Date('2026-10-31T20:00:00Z');
  const issuedAt = new Date('2026-10-31T08:00:00Z');
  const validFrom = new Date('2026-10-31T08:00:00Z');
  const expiresAt = new Date('2026-10-31T18:00:00Z'); // Ended 2 hours ago
  const retrievedAt = new Date('2026-10-31T19:00:00Z');

  const status = service.calculateFreshness(issuedAt, validFrom, expiresAt, retrievedAt, now);
  assert.equal(status, WeatherAlertStatus.EXPIRED);
});

// 13. Stale alert handling
test('Weather: 13. Stale alert handling: status becomes STALE when retrieval age exceeds threshold', () => {
  const staleThresholdHours = 6;
  const service = new WeatherService(undefined, undefined, staleThresholdHours);
  const now = new Date('2026-10-31T18:00:00Z');
  const issuedAt = new Date('2026-10-31T08:00:00Z');
  const expiresAt = new Date('2026-11-02T18:00:00Z'); // Valid for 2 days
  const retrievedAt = new Date('2026-10-31T10:00:00Z'); // Retrieved 8 hours ago (> 6h threshold)

  const status = service.calculateFreshness(issuedAt, null, expiresAt, retrievedAt, now);
  assert.equal(status, WeatherAlertStatus.STALE);
});

// 14. Unknown status handling
test('Weather: 14. Unknown status handling: status is UNKNOWN when validity cannot be determined', () => {
  const service = new WeatherService();
  const status = service.calculateFreshness(null, null, null, new Date());
  assert.equal(status, WeatherAlertStatus.UNKNOWN);
});

// 15. GET /api/weather/alerts response
test('Weather: 15. GET /api/weather/alerts returns standard envelope and cached alerts', async () => {
  const { mockPrisma, store } = createMockWeatherPrisma();
  store.push({
    id: 'alt-001',
    source: 'IMD',
    sourceAlertId: 'IMD-001',
    alertType: 'CYCLONE',
    severity: 'CRITICAL',
    issuedAt: new Date('2026-10-31T08:00:00Z'),
    validFrom: new Date('2026-10-31T08:00:00Z'),
    expiresAt: new Date('2026-11-02T08:00:00Z'),
    coverage: 'Coastal Sector',
    sourceReference: null,
    retrievedAt: new Date(),
    status: WeatherAlertStatus.ACTIVE,
    createdAt: new Date(),
    updatedAt: new Date()
  });

  const weatherService = new WeatherService(undefined, mockPrisma);
  const app = createApp({ weatherService });

  const res = await request(app).get('/api/weather/alerts');

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.total, 1);
  assert.equal(res.body.data.items[0].alertType, 'CYCLONE');
  assert.equal(res.body.data.sourceKind, 'DEMO');
  assert.equal(res.body.data.feedState, 'DEMO');
  assert.ok(res.body.requestId);
});

// 16. Empty alert results
test('Weather: 16. Empty alert results returns 200 with items: [] and total: 0', async () => {
  const { mockPrisma } = createMockWeatherPrisma();
  const weatherService = new WeatherService(undefined, mockPrisma);
  const app = createApp({ weatherService });

  const res = await request(app).get('/api/weather/alerts');

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.total, 0);
  assert.deepEqual(res.body.data.items, []);
});

// 17. Database failure
test('Weather: 17. Database failure returns 500 error envelope', async () => {
  const failingPrisma: any = {
    weatherAlert: {
      findMany: async () => {
        throw new Error('Database connection failed');
      }
    }
  };

  const weatherService = new WeatherService(undefined, failingPrisma);
  const app = createApp({ weatherService });

  const res = await request(app).get('/api/weather/alerts');

  assert.equal(res.status, 500);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, 'INTERNAL_SERVER_ERROR');
});

// 18. Cached data behavior during provider failure
test('Weather: 18. Cached data preserved and served during external provider failure', async () => {
  const { mockPrisma, store } = createMockWeatherPrisma();
  const existingAlert: WeatherAlert = {
    id: 'cached-001',
    source: 'IMD',
    sourceAlertId: 'IMD-CACHED-01',
    alertType: 'HEAVY_RAIN',
    severity: 'HIGH',
    issuedAt: new Date('2026-10-31T08:00:00Z'),
    validFrom: new Date('2026-10-31T08:00:00Z'),
    expiresAt: new Date('2026-11-02T08:00:00Z'),
    coverage: 'Existing zone',
    sourceReference: null,
    retrievedAt: new Date(),
    status: WeatherAlertStatus.ACTIVE,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  store.push(existingAlert);

  // Provider that throws an outage error
  const failingProvider = new MockWeatherProvider('IMD', [], new Error('External IMD gateway outage'));
  const weatherService = new WeatherService(failingProvider, mockPrisma);
  const app = createApp({ weatherService });

  // Client requests refresh=true during provider outage
  const res = await request(app).get('/api/weather/alerts?refresh=true');

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.total, 1, 'Previously cached alert must still be served');
  assert.equal(res.body.data.items[0].sourceAlertId, 'IMD-CACHED-01');
  assert.equal(res.body.data.feedState, 'CACHED');
  assert.equal(store.length, 1, 'Existing cache was not deleted');
});

test('Weather: unconfigured live alert endpoints return 503 without a demo fallback', async () => {
  const app = createApp();
  for (const path of ['/api/weather/alerts', '/api/weather-alerts']) {
    const res = await request(app).get(path);
    assert.equal(res.status, 503);
    assert.equal(res.body.success, false);
  }
});

test('Weather: empty cache during provider failure returns 503', async () => {
  const { mockPrisma } = createMockWeatherPrisma();
  const provider = new MockWeatherProvider('Example authority name', [], new Error('private upstream error'));
  const app = createApp({ weatherService: new WeatherService(provider, mockPrisma) });
  const res = await request(app).get('/api/weather/alerts?refresh=true');
  assert.equal(res.status, 503);
  assert.doesNotMatch(JSON.stringify(res.body), /private upstream error/);
});

test('Weather: default current conditions endpoint is disabled', async () => {
  const app = createApp({ forecastEnv: {} });
  const res = await request(app).post('/api/v1/weather/current').send({ latitude: 28.61, longitude: 77.21 });
  assert.equal(res.status, 503);
});

test('Weather: an invalid issue timestamp stays unknown after a database read', () => {
  const { mockPrisma } = createMockWeatherPrisma();
  const service = new WeatherService(undefined, mockPrisma);
  const now = new Date('2026-12-01T12:00:00Z');
  assert.equal(service.calculateFreshness(new Date(0), null, null, now, now), WeatherAlertStatus.UNKNOWN);
});

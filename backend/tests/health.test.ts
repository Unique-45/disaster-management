import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import type { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { createReadinessCheck } from '../src/db/readiness.js';
import { ServiceUnavailableError } from '../src/utils/errors.js';

test('GET /api/health returns the standard success envelope', async () => {
  const response = await request(createApp()).get('/api/health');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.success, true);
  assert.deepEqual(response.body.data, { status: 'ok' });
  assert.equal(typeof response.body.requestId, 'string');
  assert.equal(response.headers['x-request-id'], response.body.requestId);
  assert.equal(response.headers['x-powered-by'], undefined);
  assert.equal(response.headers['x-content-type-options'], 'nosniff');
  assert.equal(response.headers['cache-control'], 'no-store');
});

const requestId = 'readiness-test';
const unavailable = {
  success: false,
  error: { code: 'SERVICE_UNAVAILABLE', message: 'Service temporarily unavailable', details: [] },
  requestId
};

test('Liveness stays up without invoking the failing readiness check', async (t) => {
  const readinessCheck = t.mock.fn(async () => false);
  const app = createApp({ readinessCheck });
  const readiness = await request(app).get('/api/ready').set('x-request-id', requestId);
  assert.equal(readiness.status, 503);
  assert.equal(readinessCheck.mock.callCount(), 1);

  const liveness = await request(app).get('/api/health').set('x-request-id', requestId);
  assert.equal(liveness.status, 200);
  assert.equal(liveness.headers['x-request-id'], requestId);
  assert.deepEqual(liveness.body, { success: true, data: { status: 'ok' }, requestId });
  assert.equal(readinessCheck.mock.callCount(), 1);
});

test('Readiness reports a successful probe with correlation and no caching', async () => {
  const app = createApp({ readinessCheck: async () => true });
  const response = await request(app).get('/api/ready').set('x-request-id', requestId);

  assert.equal(response.status, 200);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(response.headers['x-request-id'], requestId);
  assert.deepEqual(response.body, { success: true, data: { status: 'ready' }, requestId });
});

test('Readiness sanitizes even typed errors from a failing probe', async () => {
  const app = createApp({ readinessCheck: async () => {
    throw new ServiceUnavailableError('SELECT credentials from synthetic_private_table');
  } });
  const response = await request(app).get('/api/ready').set('x-request-id', requestId);

  assert.equal(response.status, 503);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(response.headers['x-request-id'], requestId);
  assert.deepEqual(response.body, unavailable);
});

test('Timed-out HTTP probes keep the Prisma operation registered until it settles', async (t) => {
  let settleTransaction!: (result: boolean) => void;
  const blocked = new Promise<boolean>(resolve => {
    settleTransaction = resolve;
  });
  const transaction = t.mock.fn(() => blocked);
  const prisma = { $transaction: transaction } as unknown as Pick<PrismaClient, '$transaction'>;
  const app = createApp({ readinessCheck: createReadinessCheck(() => prisma, 10) });

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await request(app).get('/api/ready').set('x-request-id', requestId);
      assert.equal(response.status, 503);
      assert.deepEqual(response.body, unavailable);
    }
    assert.equal(transaction.mock.callCount(), 1);
  } finally {
    settleTransaction(false);
  }
});

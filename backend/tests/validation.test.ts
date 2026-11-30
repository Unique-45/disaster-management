import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createReportSchema, listReportsQuerySchema } from '../src/validators/incident.validator.js';

test('Validation: Rejects report missing description', () => {
  const result = createReportSchema.safeParse({
    id: '550e8400-e29b-41d4-a716-446655440000',
    incidentType: 'FLOOD',
    latitude: 28.6139,
    longitude: 77.209,
    severity: 'HIGH',
    createdAt: '2026-10-26T12:00:00Z'
  });

  assert.equal(result.success, false);
  if (!result.success) {
    const fields = result.error.errors.map(e => e.path.join('.'));
    assert.ok(fields.includes('description'), 'Should report description as missing');
  }
});

test('Validation: Rejects invalid latitude (> 90 or < -90)', () => {
  const result = createReportSchema.safeParse({
    id: '550e8400-e29b-41d4-a716-446655440000',
    incidentType: 'FLOOD',
    description: 'Valid description',
    latitude: 95.5,
    longitude: 77.209,
    severity: 'HIGH',
    createdAt: '2026-10-26T12:00:00Z'
  });

  assert.equal(result.success, false);
  if (!result.success) {
    const latError = result.error.errors.find(e => e.path.includes('latitude'));
    assert.ok(latError, 'Should report latitude out of bounds');
    assert.match(latError.message, /between -90 and 90/);
  }
});

test('Validation: Rejects invalid longitude (> 180 or < -180)', () => {
  const result = createReportSchema.safeParse({
    id: '550e8400-e29b-41d4-a716-446655440000',
    incidentType: 'FLOOD',
    description: 'Valid description',
    latitude: 28.6,
    longitude: -195.0,
    severity: 'HIGH',
    createdAt: '2026-10-26T12:00:00Z'
  });

  assert.equal(result.success, false);
  if (!result.success) {
    const lngError = result.error.errors.find(e => e.path.includes('longitude'));
    assert.ok(lngError, 'Should report longitude out of bounds');
    assert.match(lngError.message, /between -180 and 180/);
  }
});

test('Validation: Rejects invalid incidentType enum', () => {
  const result = createReportSchema.safeParse({
    id: '550e8400-e29b-41d4-a716-446655440000',
    incidentType: 'ALIEN_INVASION',
    description: 'Valid description',
    latitude: 28.6,
    longitude: 77.2,
    severity: 'HIGH',
    createdAt: '2026-10-26T12:00:00Z'
  });

  assert.equal(result.success, false);
  if (!result.success) {
    const typeError = result.error.errors.find(e => e.path.includes('incidentType'));
    assert.ok(typeError);
  }
});

test('Validation: Rejects invalid createdAt timestamp', () => {
  const result = createReportSchema.safeParse({
    id: '550e8400-e29b-41d4-a716-446655440000',
    incidentType: 'FLOOD',
    description: 'Valid description',
    latitude: 28.6,
    longitude: 77.2,
    severity: 'HIGH',
    createdAt: 'not-a-valid-date'
  });

  assert.equal(result.success, false);
  if (!result.success) {
    const dateError = result.error.errors.find(e => e.path.includes('createdAt'));
    assert.ok(dateError);
  }
});

test('Validation: POST /api/reports returns 400 VALIDATION_ERROR on bad input', async () => {
  const app = createApp();
  const response = await request(app)
    .post('/api/reports')
    .send({
      id: '550e8400-e29b-41d4-a716-446655440000',
      incidentType: 'FLOOD',
      description: '',
      latitude: 120.0,
      longitude: 77.2,
      createdAt: '2026-10-26T12:00:00Z'
    });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(response.body.error.details));
  assert.ok(response.body.error.details.length >= 2, 'Should have multiple field errors');
});

test('Validation: Security - Rejects client attempt to mass-assign server status in body', () => {
  const result = createReportSchema.safeParse({
    id: '550e8400-e29b-41d4-a716-446655440000',
    incidentType: 'FLOOD',
    description: 'Valid description',
    latitude: 28.6,
    longitude: 77.2,
    severity: 'HIGH',
    createdAt: '2026-10-26T12:00:00Z',
    status: 'RESOLVED', // Forbidden client field
    verificationStatus: 'VERIFIED' // Forbidden client field
  });

  assert.equal(result.success, false, 'Should reject body containing server-controlled fields');
});

test('Validation: Security - Rejects directory traversal or absolute path in photoReference', () => {
  const traversalResult = createReportSchema.safeParse({
    id: '550e8400-e29b-41d4-a716-446655440000',
    incidentType: 'FLOOD',
    description: 'Valid description',
    latitude: 28.6,
    longitude: 77.2,
    createdAt: '2026-10-26T12:00:00Z',
    photoReference: '../../etc/passwd'
  });
  assert.equal(traversalResult.success, false);

  const absoluteResult = createReportSchema.safeParse({
    id: '550e8400-e29b-41d4-a716-446655440000',
    incidentType: 'FLOOD',
    description: 'Valid description',
    latitude: 28.6,
    longitude: 77.2,
    createdAt: '2026-10-26T12:00:00Z',
    photoReference: '/var/log/system.log'
  });
  assert.equal(absoluteResult.success, false);
});

test('Validation: List query schema bounds limit between 1 and 100', () => {
  const underLimit = listReportsQuerySchema.safeParse({ limit: 0 });
  assert.equal(underLimit.success, false);

  const overLimit = listReportsQuerySchema.safeParse({ limit: 150 });
  assert.equal(overLimit.success, false);

  const validLimit = listReportsQuerySchema.safeParse({ limit: 50 });
  assert.equal(validLimit.success, true);
  if (validLimit.success) {
    assert.equal(validLimit.data.limit, 50);
  }
});

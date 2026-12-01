import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import request from 'supertest';
import { Prisma, type PrismaClient } from '@prisma/client';
import { createTestApp as createApp, reportFixture } from './helpers/sessions.js';
import { IncidentService, type ReportCreationResult } from '../src/services/incident.service.js';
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
    .post('/api/reports').set('Authorization', `Bearer ${reportFixture}`)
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

const validReport = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  incidentType: 'FLOOD',
  description: 'Synthetic incident',
  latitude: 28.6,
  longitude: 77.2,
  createdAt: '2026-10-26T12:00:00Z'
};

for (const [kind, character] of [['ASCII', 'a'], ['supplementary Unicode', '🚨']]) {
  test(`Validation: photoReference accepts 191 and rejects 192 ${kind} code points`, () => {
    const maximumReference = character.repeat(191);
    const accepted = createReportSchema.safeParse({ ...validReport, photoReference: maximumReference });
    assert.ok(accepted.success);
    assert.equal(accepted.data.photoReference, maximumReference);

    const rejected = createReportSchema.safeParse({ ...validReport, photoReference: character.repeat(192) });
    assert.ok(!rejected.success);
    assert.deepEqual(rejected.error.issues.map(issue => issue.path), [['photoReference']]);
  });
}

test('Validation: photoReference enforces the mixed Unicode boundary without truncation', () => {
  const reference = `${'a'.repeat(95)}${'🚨'.repeat(95)}é`;
  assert.equal(Array.from(reference).length, 191);

  const accepted = createReportSchema.safeParse({ ...validReport, photoReference: reference });
  assert.ok(accepted.success);
  assert.equal(accepted.data.photoReference, reference);

  const rejected = createReportSchema.safeParse({ ...validReport, photoReference: `${reference}a` });
  assert.ok(!rejected.success);
  assert.deepEqual(rejected.error.issues.map(issue => issue.path), [['photoReference']]);
});

test('Validation: photoReference preserves omitted and explicit null values', () => {
  const omitted = createReportSchema.safeParse(validReport);
  assert.ok(omitted.success);
  assert.ok(!Object.hasOwn(omitted.data, 'photoReference'));

  const explicitNull = createReportSchema.safeParse({ ...validReport, photoReference: null });
  assert.ok(explicitNull.success);
  assert.equal(explicitNull.data.photoReference, null);
});

test('Validation: photoReference accepts a valid relative reference', () => {
  const photoReference = 'reports/photo-01.jpg';
  const result = createReportSchema.safeParse({ ...validReport, photoReference });
  assert.ok(result.success);
  assert.equal(result.data.photoReference, photoReference);
});

for (const path of ['/api/reports', '/api/incidents', '/api/emergencies']) {
  test(`Validation: POST ${path} rejects over-limit photoReference before calling the incident service`, async (t) => {
    const incidentService = new IncidentService();
    const createReport = t.mock.method(incidentService, 'createReport', async () => {
      throw new Error('Unexpected incident service call');
    });
    const app = createApp({ incidentService });
    const requestId = 'photo-reference-validation-test';

    const response = await request(app)
      .post(path).set('Authorization', `Bearer ${reportFixture}`)
      .set('x-request-id', requestId)
      .send({ ...validReport, photoReference: '🚨'.repeat(192) });

    assert.equal(response.status, 400);
    assert.equal(response.headers['x-request-id'], requestId);
    assert.deepEqual(response.body, {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed for emergency report',
        details: [{ field: 'photoReference', message: 'photoReference must not exceed 191 Unicode code points' }]
      },
      requestId
    });
    assert.equal(createReport.mock.callCount(), 0);
  });
}

for (const [kind, character] of [['ASCII', 'a'], ['supplementary Unicode', '🚨']]) {
  test(`Validation: clientSubmissionId accepts 191 and rejects 192 ${kind} code points`, () => {
    const maximumId = character.repeat(191);
    const accepted = createReportSchema.safeParse({ ...validReport, clientSubmissionId: maximumId });
    assert.ok(accepted.success);
    assert.equal(accepted.data.clientSubmissionId, maximumId);

    const rejected = createReportSchema.safeParse({ ...validReport, clientSubmissionId: character.repeat(192) });
    assert.ok(!rejected.success);
    assert.deepEqual(rejected.error.issues.map(issue => issue.path), [['clientSubmissionId']]);
  });
}

test('Validation: POST /api/reports uses the UUID fallback when clientSubmissionId is omitted', async (t) => {
  const findUnique = t.mock.fn(async () => ({
    ...validReport,
    createdAt: new Date(validReport.createdAt),
    reporterId: '00000000-0000-4000-8000-000000000004',
    locationAccuracyMeters: null, locationCapturedAt: null, locationSource: null, photoReference: null, severity: 'UNKNOWN',
    status: 'RECEIVED',
    receivedAt: new Date('2026-10-26T12:00:01Z')
  }));
  const tx = { incidentReport: { findUnique }, $queryRaw: async () => [] };
  const prisma = { ...tx, $transaction: async (work: (client: typeof tx) => unknown) => work(tx) } as unknown as PrismaClient;
  const app = createApp({ incidentService: new IncidentService(prisma) });

  const response = await request(app).post('/api/reports').send(validReport).set('Authorization', `Bearer ${reportFixture}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.reportId, validReport.id);
  assert.equal(findUnique.mock.callCount(), 1);
  assert.deepEqual(findUnique.mock.calls[0].arguments, [{ where: { clientSubmissionId: validReport.id } }]);
});

for (const path of ['/api/reports', '/api/incidents', '/api/emergencies']) {
  test(`Validation: POST ${path} rejects over-limit clientSubmissionId before calling the incident service`, async (t) => {
    const incidentService = new IncidentService();
    const createReport = t.mock.method(incidentService, 'createReport', async () => {
      throw new Error('Unexpected incident service call');
    });
    const app = createApp({ incidentService });

    const response = await request(app)
      .post(path).set('Authorization', `Bearer ${reportFixture}`)
      .send({ ...validReport, clientSubmissionId: '🚨'.repeat(192) });

    assert.equal(response.status, 400);
    const requestId = response.headers['x-request-id'];
    assert.match(requestId, /\S/);
    assert.deepEqual(response.body, {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed for emergency report',
        details: [{ field: 'clientSubmissionId', message: 'clientSubmissionId must not exceed 191 Unicode code points' }]
      },
      requestId
    });
    assert.equal(createReport.mock.callCount(), 0);
  });
}

const reportCreationResult = {
  reportId: validReport.id,
  incident_id: validReport.id,
  status: 'RECEIVED',
  receivedAt: '2026-10-26T12:00:01.000Z',
  duplicate: false
} satisfies ReportCreationResult;

const malformedReportResults = [
  ['missing reportId', { reportId: undefined }],
  ['missing incident_id', { incident_id: undefined }],
  ['empty identifiers', { reportId: '', incident_id: '' }],
  ['mismatched identifiers', { incident_id: '550e8400-e29b-41d4-a716-446655440001' }],
  ['non-UUID identifiers', { reportId: 'synthetic-private-marker', incident_id: 'synthetic-private-marker' }],
  ['missing status', { status: undefined }],
  ['empty status', { status: '' }],
  ['unsupported status', { status: 'synthetic-private-marker' }],
  ['missing receivedAt', { receivedAt: undefined }],
  ['invalid date string', { receivedAt: 'synthetic-private-marker' }],
  ['invalid calendar date', { receivedAt: '2026-02-30T12:00:01.000Z' }],
  ['malformed timestamp', { receivedAt: '2026-10-26 12:00:01Z' }],
  ['missing duplicate', { duplicate: undefined }],
  ['string duplicate', { duplicate: 'false' }],
  ['numeric duplicate', { duplicate: 0 }],
  ['null duplicate', { duplicate: null }],
  ['unexpected internal field', { internalDetails: 'synthetic-private-marker' }]
] as const;

for (const path of ['/api/reports', '/api/incidents', '/api/emergencies']) {
  for (const [duplicate, statusCode] of [[false, 201], [true, 200]] as const) {
    test(`Validation: POST ${path} returns ${statusCode} with the complete report response`, async (t) => {
      const result = { ...reportCreationResult, duplicate };
      const incidentService = new IncidentService();
      t.mock.method(incidentService, 'createReport', async () => result);
      const app = createApp({ incidentService });
      const requestId = 'report-response-validation-test';

      const response = await request(app).post(path).set('x-request-id', requestId).send(validReport).set('Authorization', `Bearer ${reportFixture}`);

      assert.equal(response.status, statusCode);
      assert.equal(response.headers['x-request-id'], requestId);
      assert.deepEqual(response.body, { success: true, data: result, requestId });
    });
  }

  const malformedCases = path === '/api/reports' ? malformedReportResults : malformedReportResults.slice(0, 1);
  for (const [name, fields] of malformedCases) {
    test(`Validation: POST ${path} rejects report service output with ${name}`, async (t) => {
      const result = Object.fromEntries(
        Object.entries({ ...reportCreationResult, ...fields }).filter(([, value]) => value !== undefined)
      );
      const incidentService = new IncidentService();
      const createReport = t.mock.method(incidentService, 'createReport', async () => {
        return result as unknown as ReportCreationResult;
      });
      const app = createApp({ incidentService });
      const requestId = 'report-response-validation-test';

      const response = await request(app).post(path).set('x-request-id', requestId).send(validReport).set('Authorization', `Bearer ${reportFixture}`);

      assert.equal(createReport.mock.callCount(), 1);
      assert.equal(response.status, 500);
      assert.equal(response.headers['x-request-id'], requestId);
      assert.deepEqual(response.body, {
        success: false,
        error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred', details: [] },
        requestId
      });
    });
  }
}

const parserCases = [
  {
    name: 'malformed JSON',
    body: '{"description":"synthetic-private-marker"',
    status: 400,
    code: 'BAD_REQUEST',
    message: 'Request body contains invalid JSON'
  },
  {
    name: 'oversized JSON',
    body: JSON.stringify({ description: `synthetic-private-marker${'x'.repeat(1024 * 1024)}` }),
    status: 413,
    code: 'PAYLOAD_TOO_LARGE',
    message: 'Request body exceeds the allowed size'
  }
];

for (const path of ['/api/reports', '/api/incidents', '/api/emergencies']) {
  for (const parserCase of parserCases) {
    test(`Validation: POST ${path} safely rejects ${parserCase.name}`, async (t) => {
      const incidentService = new IncidentService();
      const createReport = t.mock.method(incidentService, 'createReport', async () => {
        throw new Error('Unexpected incident service call');
      });
      const app = createApp({ incidentService });
      const requestId = 'parser-validation-test';

      const response = await request(app)
        .post(path).set('Authorization', `Bearer ${reportFixture}`)
        .set('x-request-id', requestId)
        .type('json')
        .send(parserCase.body);

      assert.equal(response.status, parserCase.status);
      assert.equal(response.headers['x-request-id'], requestId);
      assert.deepEqual(response.body, {
        success: false,
        error: { code: parserCase.code, message: parserCase.message, details: [] },
        requestId
      });
      assert.equal(createReport.mock.callCount(), 0);
    });
  }
}

test('Validation: POST /api/reports keeps unexpected service errors as safe 500 responses', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const incidentService = new IncidentService();
  const createReport = t.mock.method(incidentService, 'createReport', async () => {
    throw Object.assign(new SyntaxError('Unexpected internal syntax error'), {
      body: 'synthetic-private-marker',
      status: 400
    });
  });
  const app = createApp({ incidentService });

  const response = await request(app)
    .post('/api/reports').set('Authorization', `Bearer ${reportFixture}`)
    .send({
      id: '550e8400-e29b-41d4-a716-446655440000',
      incidentType: 'FLOOD',
      description: 'Synthetic incident',
      latitude: 28.6,
      longitude: 77.2,
      createdAt: '2026-10-26T12:00:00Z'
    });

  const requestId = response.headers['x-request-id'];
  assert.match(requestId, /\S/);
  assert.equal(response.status, 500);
  assert.deepEqual(response.body, {
    success: false,
    error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred', details: [] },
    requestId
  });
  assert.equal(createReport.mock.callCount(), 1);
  assert.equal(log.mock.callCount(), 0);
});

test('Database report failures produce one safe log per request with the correct correlation', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const error = new Prisma.PrismaClientInitializationError(
    'mysql://test-user:private-password@private-host/db; token=private-token; sample@example.invalid; location=12.345,67.890',
    '6.19.3',
    'P1001'
  );
  const findUnique = t.mock.fn(async () => { throw error; });
  const tx = { incidentReport: { findUnique }, $queryRaw: async () => [] };
  const prisma = { ...tx, $transaction: async (work: (client: typeof tx) => unknown) => work(tx) } as unknown as PrismaClient;
  const app = createApp({ incidentService: new IncidentService(prisma) });
  const ids = ['8dd282f0-a869-48b7-aae1-3fb0de253cbd', '976a2309-9806-4210-92e6-cb3e53987df5'];
  const privateId = 'user@example.invalid';
  const requests = [...ids, privateId, undefined];
  const responses = await Promise.all(requests.map(requestId => {
    const submission = request(app).post('/api/reports').set('Authorization', `Bearer ${reportFixture}`);
    if (requestId) submission.set('x-request-id', requestId);
    return submission.send({ ...validReport, description: 'Synthetic private report body' });
  }));

  for (const [index, response] of responses.entries()) {
    const requestId = requests[index] ?? response.headers['x-request-id'];
    assert.equal(response.status, 500);
    assert.equal(response.headers['x-request-id'], requestId);
    assert.deepEqual(response.body, {
      success: false,
      error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred', details: [] },
      requestId
    });
  }

  const generatedId = responses.at(-1)!.headers['x-request-id'];
  assert.match(generatedId, /^[0-9a-f-]{36}$/i);
  assert.ok(!ids.includes(generatedId));
  assert.equal(findUnique.mock.callCount(), requests.length);
  assert.equal(log.mock.callCount(), requests.length);
  const events = log.mock.calls.map(call => {
    assert.equal(call.arguments.length, 1);
    return JSON.parse(String(call.arguments[0]));
  });
  const expected = { event: 'database_failure', operation: 'http_request', code: 'P1001', context: 'http' };
  assert.deepEqual(events.filter(event => 'requestId' in event).sort((a, b) => a.requestId.localeCompare(b.requestId)),
    [...ids, generatedId].sort((a, b) => a.localeCompare(b)).map(requestId => ({ ...expected, requestId })));
  assert.deepEqual(events.filter(event => 'requestIdSha256' in event), [
    { ...expected, requestIdSha256: createHash('sha256').update(privateId).digest('hex') }
  ]);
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

  const backslashResult = createReportSchema.safeParse({
    ...validReport,
    photoReference: 'reports\\photo.jpg'
  });
  assert.equal(backslashResult.success, false);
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

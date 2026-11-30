import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import express from 'express';
import { UserRole } from '@prisma/client';
import { createApp } from '../src/app.js';
import { generateToken, verifyToken } from '../src/utils/token.js';
import { optionalAuthenticate, requireAuth, authorize } from '../src/middleware/authenticate.js';
import { loadConfig } from '../src/config/env.js';

function createMockAuthPrisma() {
  const users = [
    {
      id: '00000000-0000-0000-0000-000000000001',
      displayName: 'System Admin',
      role: UserRole.ADMIN,
      isActive: true
    },
    {
      id: '00000000-0000-0000-0000-000000000002',
      displayName: 'Field Operator',
      role: UserRole.OPERATOR,
      isActive: true
    },
    {
      id: '00000000-0000-0000-0000-000000000003',
      displayName: 'Citizen Jane',
      role: UserRole.CITIZEN,
      isActive: true
    },
    {
      id: '00000000-0000-0000-0000-000000000004',
      displayName: 'Inactive User',
      role: UserRole.CITIZEN,
      isActive: false
    }
  ];

  return {
    user: {
      findUnique: async ({ where }: any) => {
        return users.find(u => u.id === where.id) || null;
      }
    }
  } as any;
}

test('Auth: generateToken and verifyToken work correctly with payload and HS256', () => {
  const user = {
    id: '00000000-0000-0000-0000-000000000001',
    role: UserRole.OPERATOR,
    displayName: 'Test Operator'
  };

  const token = generateToken(user);
  assert.equal(typeof token, 'string');

  const decoded = verifyToken(token);
  assert.equal(decoded.id, user.id);
  assert.equal(decoded.role, UserRole.OPERATOR);
  assert.equal(decoded.displayName, user.displayName);
});

test('Auth: Production environment rejects weak or default JWT secret', () => {
  assert.throws(
    () => loadConfig({
      NODE_ENV: 'production',
      PORT: '3000',
      DATABASE_URL: 'mysql://user:pass@localhost:3306/db',
      JWT_SECRET: 'too-short'
    }),
    /JWT_SECRET must be at least 32 characters long in production mode/
  );

  assert.throws(
    () => loadConfig({
      NODE_ENV: 'production',
      PORT: '3000',
      DATABASE_URL: 'mysql://user:pass@localhost:3306/db',
      JWT_SECRET: 'dev-secret-key-disaster-management-2026'
    }),
    /cannot be a default development secret/
  );
});

test('Auth: GET /api/auth/me without token returns 401 UNAUTHORIZED', async () => {
  const app = createApp();
  const response = await request(app).get('/api/auth/me');

  assert.equal(response.status, 401);
  assert.equal(response.body.success, false);
  assert.equal(response.body.error.code, 'UNAUTHORIZED');
  assert.ok(response.body.requestId);
});

test('Auth: GET /api/auth/me with malformed token returns 401 INVALID_TOKEN_FORMAT', async () => {
  const app = createApp();
  const response = await request(app)
    .get('/api/auth/me')
    .set('Authorization', 'NotBearer 12345');

  assert.equal(response.status, 401);
  assert.equal(response.body.success, false);
  assert.equal(response.body.error.code, 'INVALID_TOKEN_FORMAT');
});

test('Auth: GET /api/auth/me with valid Bearer token returns authenticated user', async () => {
  const app = createApp();
  const user = {
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.ADMIN,
    displayName: 'Super Admin'
  };
  const token = generateToken(user);

  const response = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data.user.id, user.id);
  assert.equal(response.body.data.user.role, UserRole.ADMIN);
  assert.equal(response.body.data.user.displayName, user.displayName);
});

test('Auth: Security - POST /api/auth/token rejects arbitrary role elevation in body', async () => {
  const mockPrisma = createMockAuthPrisma();
  const app = createApp({ prismaClient: mockPrisma });

  // Attempt to elevate privileges by sending "role": "ADMIN" in request body
  const response = await request(app)
    .post('/api/auth/token')
    .send({
      userId: '00000000-0000-0000-0000-000000000003',
      role: 'ADMIN'
    });

  // Strict validator must reject unknown role field with 400 VALIDATION_ERROR
  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
});

test('Auth: Security - POST /api/auth/token only issues token for valid active users in database', async () => {
  const mockPrisma = createMockAuthPrisma();
  const app = createApp({ prismaClient: mockPrisma });

  // 1. Unknown user -> 401 Unauthorized
  const unknownRes = await request(app)
    .post('/api/auth/token')
    .send({ userId: '00000000-0000-0000-0000-999999999999' });
  assert.equal(unknownRes.status, 401);
  assert.equal(unknownRes.body.error.code, 'UNAUTHORIZED');

  // 2. Inactive user -> 401 Unauthorized
  const inactiveRes = await request(app)
    .post('/api/auth/token')
    .send({ userId: '00000000-0000-0000-0000-000000000004' });
  assert.equal(inactiveRes.status, 401);

  // 3. Valid user -> 200 OK with role derived from database
  const validRes = await request(app)
    .post('/api/auth/token')
    .send({ userId: '00000000-0000-0000-0000-000000000002' });
  assert.equal(validRes.status, 200);
  assert.equal(validRes.body.success, true);
  assert.equal(validRes.body.data.user.role, UserRole.OPERATOR);
  assert.ok(validRes.body.data.token);
});

test('Auth: Role-based authorization rejects CITIZEN on OPERATOR/ADMIN endpoints with 403 FORBIDDEN', async () => {
  const testApp = express();
  testApp.use(express.json());
  testApp.get('/test-operator', optionalAuthenticate, requireAuth, authorize(UserRole.OPERATOR, UserRole.ADMIN), (_req, res) => {
    res.json({ success: true, allowed: true });
  });

  const citizenToken = generateToken({
    id: '00000000-0000-0000-0000-000000000003',
    role: UserRole.CITIZEN,
    displayName: 'Citizen Jane'
  });

  const operatorToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR,
    displayName: 'Operator John'
  });

  // Citizen attempt -> 403 Forbidden
  const forbiddenRes = await request(testApp)
    .get('/test-operator')
    .set('Authorization', `Bearer ${citizenToken}`);

  assert.equal(forbiddenRes.status, 403);
  assert.equal(forbiddenRes.body.success, false);
  assert.equal(forbiddenRes.body.error.code, 'FORBIDDEN');
  assert.match(forbiddenRes.body.error.message, /lacks permission/);

  // Operator attempt -> 200 OK
  const allowedRes = await request(testApp)
    .get('/test-operator')
    .set('Authorization', `Bearer ${operatorToken}`);

  assert.equal(allowedRes.status, 200);
  assert.equal(allowedRes.body.success, true);
  assert.equal(allowedRes.body.allowed, true);
});

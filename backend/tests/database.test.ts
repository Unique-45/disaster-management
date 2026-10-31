import assert from 'node:assert/strict';
import test from 'node:test';
import { getPrismaClient } from '../src/db/client.js';
import { loadConfig } from '../src/config/env.js';

test('Database configuration loads default or configured DATABASE_URL in test mode', () => {
  const config = loadConfig({ NODE_ENV: 'test', PORT: '3000' });
  assert.equal(typeof config.databaseUrl, 'string');
  assert.match(config.databaseUrl, /^mysql:\/\//);
});

test('Database configuration enforces DATABASE_URL in production mode', () => {
  assert.throws(
    () => loadConfig({ NODE_ENV: 'production', PORT: '3000', DATABASE_URL: '' }),
    /DATABASE_URL is required in production mode/
  );
});

test('Prisma Client initializes with all 8 core models from DATABASE_SCHEMA.md', () => {
  const prisma = getPrismaClient();

  assert.ok(prisma.user, 'User model delegate must exist');
  assert.ok(prisma.incidentReport, 'IncidentReport model delegate must exist');
  assert.ok(prisma.incidentStatusHistory, 'IncidentStatusHistory model delegate must exist');
  assert.ok(prisma.roadClosure, 'RoadClosure model delegate must exist');
  assert.ok(prisma.assistanceOffer, 'AssistanceOffer model delegate must exist');
  assert.ok(prisma.rescueTeam, 'RescueTeam model delegate must exist');
  assert.ok(prisma.rescueAssignment, 'RescueAssignment model delegate must exist');
  assert.ok(prisma.weatherAlert, 'WeatherAlert model delegate must exist');
});

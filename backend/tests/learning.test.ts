import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('learning manifest lists only currently reviewed material and safely rejects invalid files', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'resq-learning-'));
  t.after(async () => {
    delete process.env.RESQ_LEARNING_MANIFEST_PATH;
    await rm(folder, { recursive: true });
  });
  const file = join(folder, 'reviewed.json');
  const api = request(createApp());
  const endpoint = '/api/v1/learning';
  assert.deepEqual((await api.get(endpoint).expect(200)).body.data, { enabled: false, lessons: [] });
  process.env.RESQ_LEARNING_MANIFEST_PATH = file;
  const now = Date.now();
  const fixture = { id: 'fixture', title: 'Fixture lesson', locale: 'en', format: 'CHECKLIST', content: ['Synthetic fixture'],
    source: 'https://authority.example.invalid', reviewerReference: 'review-fixture',
    reviewedAt: new Date(now - 60_000).toISOString(), expiresAt: new Date(now + 60_000).toISOString() };
  await writeFile(file, JSON.stringify({ version: 'fixture-1', lessons: [fixture,
    { ...fixture, id: 'expired', expiresAt: new Date(now - 10_000).toISOString() }] }));
  const live = await api.get(endpoint).expect(200);
  assert.equal(live.body.data.version, 'fixture-1');
  assert.deepEqual(live.body.data.lessons, [fixture]);
  await writeFile(file, JSON.stringify({ version: 'fixture-2', lessons: [{ ...fixture, source: 'data:invalid' }] }));
  await api.get(endpoint).expect(503);
});

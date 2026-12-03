import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { purgeExpiredAnalyticsAccess } from '../../src/services/analyticsRetention.js';

test('governed analytics authorizes, suppresses, reconciles and audits exports', {
  skip: process.env.RUN_ANALYTICS_MYSQL !== 'true'
}, async t => {
  const url = new URL(process.env.DATABASE_URL!);
  const socket = url.searchParams.get('socket')!;
  assert.match(socket, /^\/tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.pathname, '/resq_faculty_demo');
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const [server] = await db.$queryRaw<{ datadir: string; offline: bigint }[]>
    `SELECT @@datadir AS datadir, @@skip_networking AS offline`;
  assert.equal(Number(server.offline), 1);
  assert.equal(await realpath(server.datadir), await realpath(join(dirname(socket), 'data')));

  const api = request(createApp({ prismaClient: db }));
  const fixture = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  async function login(account: string, surface: string) {
    const response = await api.post('/api/v1/auth/login').send({
      email: `${account}@resq-demo.invalid`, password: fixture[account], surface
    }).expect(200);
    return response.body.data as { token: string; user: { id: string } };
  }
  const admin = await login('admin', 'admin');
  const outside = await login('reviewer', 'admin');
  const citizen = await login('citizen', 'citizen');
  const scope = 'analytics-' + randomUUID();
  const otherScope = 'analytics-' + randomUUID();
  const now = new Date();
  const end = new Date(now);
  end.setUTCHours(0, 0, 0, 0);
  end.setUTCDate(end.getUTCDate() - (end.getUTCDay() + 6) % 7);
  const start = new Date(end.getTime() - 7 * 86400000);
  const receivedAt = new Date(start.getTime() + 3600000);
  const oldPolicy = process.env.RESQ_ANALYTICS_POLICY;
  process.env.RESQ_ANALYTICS_POLICY = JSON.stringify({
    version: 'fixture-v1', accessRetentionDays: 60,
    jurisdictionCoverage: { [scope]: start.toISOString().slice(0, 10), [otherScope]: start.toISOString().slice(0, 10) },
    sources: ['reports', 'sos', 'ground', 'assignments', 'assistance', 'compensation', 'wallet', 'accountActivity', 'privilegedAccountActivity']
  });
  t.after(() => {
    if (oldPolicy === undefined) delete process.env.RESQ_ANALYTICS_POLICY;
    else process.env.RESQ_ANALYTICS_POLICY = oldPolicy;
  });
  await db.staffJurisdictionGrant.createMany({ data: [
    { userId: admin.user.id, role: 'ADMIN', jurisdictionKey: scope, permission: 'ANALYTICS',
      validFrom: new Date(now.getTime() - 30000), expiresAt: new Date(now.getTime() + 3600000) },
    { userId: outside.user.id, role: 'ADMIN', jurisdictionKey: otherScope, permission: 'ANALYTICS',
      validFrom: new Date(now.getTime() - 30000), expiresAt: new Date(now.getTime() + 3600000) },
    { userId: outside.user.id, role: 'ADMIN', jurisdictionKey: scope, permission: 'READ',
      validFrom: new Date(now.getTime() - 30000), expiresAt: new Date(now.getTime() + 3600000) }
  ] });
  const subjects = Array.from({ length: 5 }, () => ({ id: randomUUID() }));
  await db.user.createMany({ data: subjects });
  await db.privilegedAccessEvent.createMany({ data: [
    ...subjects.map(({ id }) => ({ userId: id, actor: id, action: 'MFA_SIGN_IN', jurisdictionKey: scope, occurredAt: receivedAt })),
    ...subjects.map(({ id }) => ({ userId: id, actor: id, action: 'MFA_REJECTED', jurisdictionKey: otherScope, occurredAt: receivedAt })),
    ...subjects.map(({ id }) => ({ userId: id, actor: id, action: 'HISTORY_VIEWED', jurisdictionKey: scope, occurredAt: receivedAt }))
  ] });
  const common = { createdAt: receivedAt, receivedAt, incidentType: 'FLOOD', description: 'private fixture details' } as const;
  await db.incidentReport.createMany({ data: [
    ...subjects.map(({ id }) => ({ ...common, jurisdictionKey: scope, reporterId: id,
      clientSubmissionId: randomUUID(), verificationStatus: 'VERIFIED' as const })),
    ...Array.from({ length: 5 }, () => ({ ...common, jurisdictionKey: scope, reporterId: subjects[0].id,
      clientSubmissionId: randomUUID() })),
    ...subjects.map(({ id }) => ({ ...common, jurisdictionKey: otherScope, reporterId: id,
      clientSubmissionId: randomUUID(), verificationStatus: 'VERIFIED' as const })),
    { ...common, receivedAt: end, jurisdictionKey: scope, reporterId: subjects[0].id,
      clientSubmissionId: randomUUID(), verificationStatus: 'VERIFIED' }
  ] });
  await db.groundReport.createMany({ data: subjects.flatMap(({ id }) => [
    { reporterId: id, type: 'FLOOD' as const, communityJurisdiction: scope, description: 'private fixture details',
      clientSubmissionId: randomUUID(), submissionDigest: 'a'.repeat(64), createdAt: receivedAt, status: 'VERIFIED' as const },
    { reporterId: id, type: 'FLOOD' as const, communityJurisdiction: scope, description: 'private fixture details',
      clientSubmissionId: randomUUID(), submissionDigest: 'b'.repeat(64), createdAt: receivedAt, assessmentAt: receivedAt }
  ]) });
  const path = '/api/v1/analytics';
  const get = (suffix: string, session = admin) => api.get(path + suffix).auth(session.token, { type: 'bearer' });
  await api.get(path).expect(401);
  await get(`?jurisdiction=${scope}`, citizen).expect(403);
  await get(`?jurisdiction=${scope}`, outside).expect(404);
  await get(`/export?jurisdiction=${otherScope}`).expect(404);
  await get(`?jurisdiction=${scope}&weeksAgo=0`).expect(400);
  assert.deepEqual((await get('/scopes').expect(200)).body.data.items, [scope]);
  const query = `?jurisdiction=${scope}`;
  const view = (await get(query).expect(200)).body.data;
  assert.equal(view.periodStart, start.toISOString());
  assert.equal(view.periodEnd, end.toISOString());
  assert.deepEqual(view.metrics[0].cells, [{ label: 'Verified', countBand: [5, 9] }, { label: 'Other', countBand: null }]);
  assert.deepEqual(view.metrics.find((m: { id: string }) => m.id === 'ground').cells, [
    { label: 'Verified', countBand: [5, 9] },
    { label: 'Other with advisory assessment', countBand: [5, 9] },
    { label: 'Other without advisory assessment', countBand: null }
  ]);
  assert.equal(view.metrics.find((m: { id: string }) => m.id === 'missingPerson').availability, 'UNAVAILABLE');
  assert.deepEqual(view.metrics.find((m: { id: string }) => m.id === 'privilegedAccountActivity').cells, [
    { label: 'MFA sign-in', countBand: [5, 9] },
    { label: 'Rejected MFA', countBand: null },
    { label: 'Account lifecycle', countBand: null }
  ]);
  assert.ok(!JSON.stringify(view).includes('private fixture details'));
  assert.ok(!JSON.stringify(view).includes(subjects[0].id));
  const exported = (await get('/export' + query).expect(200)).body.data;
  assert.deepEqual(exported.metrics, view.metrics);
  const audits = await db.analyticsAccess.findMany({ where: { jurisdictionKey: scope }, orderBy: { accessedAt: 'asc' } });
  assert.deepEqual(audits.map(audit => [audit.actorId, audit.action]), [[admin.user.id, 'VIEW'], [admin.user.id, 'EXPORT']]);
  assert.equal(audits[0].expiresAt!.getTime() - audits[0].accessedAt.getTime(), 60 * 86400000);
  await assert.rejects(db.analyticsAccess.delete({ where: { id: audits[0].id } }));
  await assert.rejects(db.analyticsAccess.update({ where: { id: audits[0].id }, data: { expiresAt: now } }));
  const auditEntry = { jurisdictionKey: scope, action: 'VIEW', periodStart: start, policyVersion: 'fixture-v1' };
  const expired = await db.analyticsAccess.create({ data: { ...auditEntry, actorId: admin.user.id,
    accessedAt: new Date(now.getTime() - 31 * 86400000), expiresAt: new Date(now.getTime() - 86400000) } });
  const other = await db.analyticsAccess.create({ data: { ...auditEntry, actorId: outside.user.id } });
  await assert.rejects(db.analyticsAccess.delete({ where: { id: other.id } }));
  await db.analyticsAccess.createMany({ data: Array.from({ length: 25 }, () => ({
    ...auditEntry, accessedAt: now, actorId: admin.user.id
  })) });
  const endpoint = '/activity' + query + '&days=90';
  await get(endpoint, outside).expect(404);
  await get(endpoint, citizen).expect(403);
  await get(endpoint + '&before=' + other.id).expect(400);
  await get(endpoint + '&before=' + expired.id).expect(400);
  const first = (await get(endpoint).expect(200)).body.data;
  const second = (await get(endpoint + '&before=' + first.nextCursor).expect(200)).body.data;
  const ids = [...first.items, ...second.items].map(({ id }: { id: string }) => id);
  assert.equal(first.items.length, 25);
  assert.equal(second.items.length, 2);
  assert.equal(new Set(ids).size, 27);
  assert.ok(!ids.includes(expired.id) && !ids.includes(other.id));
  assert.equal((await get(endpoint + '&action=EXPORT').expect(200)).body.data.items.length, 1);
  const beforePurge = (await db.analyticsRetentionRun.aggregate({ _sum: { records: true } }))._sum.records ?? 0;
  await assert.rejects(db.$transaction(async tx => {
    await tx.analyticsAccess.delete({ where: { id: expired.id } });
    throw new Error('Fixture retention rollback');
  }), /Fixture retention rollback/);
  assert.equal(await db.analyticsAccess.count({ where: { id: expired.id } }), 1);
  assert.equal((await db.analyticsRetentionRun.aggregate({ _sum: { records: true } }))._sum.records ?? 0, beforePurge);
  const purged = await Promise.all([purgeExpiredAnalyticsAccess(db), purgeExpiredAnalyticsAccess(db)]);
  assert.equal(purged.reduce((total, count) => total + count, 0), 1);
  assert.equal(await db.analyticsAccess.count({ where: { id: expired.id } }), 0);
  assert.equal(await db.analyticsAccess.count({ where: { id: other.id } }), 1);
  assert.equal((await db.analyticsRetentionRun.aggregate({ _sum: { records: true } }))._sum.records, beforePurge + 1);
  await db.staffJurisdictionGrant.updateMany({ where: { userId: admin.user.id, jurisdictionKey: scope, permission: 'ANALYTICS' },
    data: { revokedAt: now } });
  await get(query).expect(404);
});

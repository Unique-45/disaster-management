import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { base32Alphabet, codeAt, decodeFactor } from '../../src/services/privilegedFactor.js';

test('privileged enrollment, scoped provisioning, MFA, recovery and revocation on disposable MySQL', {
  skip: process.env.RUN_PRIVILEGED_MYSQL !== 'true', timeout: 60_000
}, async t => {
  const url = new URL(process.env.DATABASE_URL!);
  const socket = url.searchParams.get('socket')!;
  assert.match(socket, /^\/tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.pathname, '/resq_faculty_demo');
  assert.equal(url.hostname, 'localhost');
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const [identity] = await db.$queryRaw<{ datadir: string; offline: bigint }[]>`
    SELECT @@datadir AS datadir, @@skip_networking AS offline
  `;
  assert.equal(Number(identity.offline), 1);
  assert.equal(await realpath(identity.datadir), await realpath(join(dirname(socket), 'data')));
  const api = request(createApp({ prismaClient: db }));
  const root = '/api/v1';
  const path = root + '/privileged-access';
  const password = 'Synthetic credential for verification';
  const token = () => randomBytes(32).toString('base64url');
  const secret = () => Array.from(randomBytes(32), value => base32Alphabet[value & 31]).join('');
  const totp = (value: string, offset = 0) => codeAt(decodeFactor(value), BigInt(Math.floor(Date.now() / 30_000) + offset));
  const login = (email: string, surface: string, code?: string, credential = password) =>
    api.post(root + '/auth/login').send({ email, password: credential, surface, code });
  const bearer = (value: string) => 'Bearer ' + value;
  const accounts = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  const legacy = (await login('admin@resq-demo.invalid', 'admin', undefined, accounts.admin).expect(200)).body.data.token;
  const citizen = (await login('citizen@resq-demo.invalid', 'citizen', undefined, accounts.citizen).expect(200)).body.data.token;
  process.env.RESQ_LOCAL_DEMO = 'false';
  process.env.STAFF_MFA_ENFORCED = 'true';
  process.env.STAFF_MFA_KEY = randomBytes(32).toString('hex');
  await api.get(root + '/auth/me').set('Authorization', bearer(legacy)).expect(401);
  await login('admin@resq-demo.invalid', 'admin', undefined, accounts.admin).expect(403);
  await api.post('/api/auth/token').send({ userId: '00000000-0000-4000-8000-000000000001' }).expect(410);
  await api.post(path).set('Authorization', bearer(citizen)).send({}).expect(403);
  const adminEmail = 'phase8-admin@example.invalid';
  const adminInvite = token();
  const adminFactor = secret();
  const manifest = join(dirname(socket), 'staff-manifest.json');
  await writeFile(manifest, JSON.stringify({ operation: 'BOOTSTRAP', actor: 'phase8-fixture', input: {
    email: adminEmail, role: 'ADMIN', displayName: 'Phase 8 fixture controller', validDays: 90, invitation: adminInvite
  } }), { flag: 'wx', mode: 0o600 });
  const output = execFileSync(process.execPath, ['--import', 'tsx', 'scripts/manage-privileged-access.ts', manifest], { encoding: 'utf8' });
  assert.ok(!output.includes(adminInvite));
  const admin = { id: JSON.parse(output).userId as string };
  const enroll = (email: string, invitation: string, factor: string, code = totp(factor, -1)) =>
    api.post(path + '/enroll').send({ email, invitation, factor, code, password });
  await enroll(adminEmail, adminInvite, adminFactor, totp(adminFactor, -3)).expect(401);
  await enroll(adminEmail, adminInvite, adminFactor).expect(200, { success: true, data: { enrolled: true } });
  await enroll(adminEmail, adminInvite, adminFactor).expect(401);
  const missing = await login(adminEmail, 'admin').expect(401);
  assert.equal(missing.body.error.code, 'MFA_REQUIRED');
  await login(adminEmail, 'citizen', totp(adminFactor)).expect(400);
  await login(adminEmail, 'rescue', totp(adminFactor)).expect(403);
  const code = totp(adminFactor);
  const results = await Promise.all([login(adminEmail, 'admin', code), login(adminEmail, 'admin', code)]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 401]);
  const adminToken = results.find(result => result.status === 200)!.body.data.token;
  const scopedAdmin = { Authorization: bearer(adminToken) };
  const pendingCitizen = await db.user.create({ data: { isActive: false, role: 'CITIZEN',
    accountLifecycleState: 'VERIFIED_AWAITING_ACTIVATION', credential: { create: {
      emailAddress: 'verified-person@example.invalid', emailLookupKey: Buffer.from('verified-person@example.invalid'), emailVerifiedAt: new Date()
    } } } });
  const accountsPath = root + '/operations/accounts';
  await api.get(accountsPath).set(scopedAdmin).expect(403);
  await api.post(accountsPath + '/' + pendingCitizen.id + '/activate').set(scopedAdmin).expect(403);
  process.env.RESQ_CITIZEN_ACTIVATORS = admin.id;
  const directory = await api.get(accountsPath).set(scopedAdmin).expect(200);
  const citizenRow = directory.body.data.items.find((item: { id: string }) => item.id === pendingCitizen.id);
  assert.equal(citizenRow.activationAllowed, true);
  assert.equal(citizenRow.maskedMailbox, 'v***@example.invalid');
  await api.post(accountsPath + '/' + pendingCitizen.id + '/activate').set(scopedAdmin).expect(200);
  await api.post(accountsPath + '/' + pendingCitizen.id + '/activate').set(scopedAdmin).expect(409);
  const jurisdiction = 'phase8-fixture';
  await db.staffJurisdictionGrant.createMany({ data: ['ASSIGN', 'READ', 'LOCATION'].map(permission => ({
    permission: permission as 'ASSIGN' | 'READ' | 'LOCATION', userId: admin.id, role: 'ADMIN', jurisdictionKey: jurisdiction,
    validFrom: new Date(Date.now() - 1000), expiresAt: new Date(Date.now() + 35 * 86_400_000)
  })) });
  const operatorEmail = 'phase8-operator@example.invalid';
  const operator = { email: operatorEmail, displayName: 'Phase 8 fixture operator', role: 'OPERATOR',
    permissions: ['READ', 'LOCATION'], jurisdiction, validDays: 30, invitation: token() };
  await api.post(path).set(scopedAdmin).send({ ...operator, role: 'ADMIN' }).expect(400);
  await api.post(path).set(scopedAdmin).send({ ...operator, jurisdiction: 'outside' }).expect(404);
  await api.post(path).set(scopedAdmin).send({ ...operator, permissions: ['REVIEW'] }).expect(404);
  await api.post(path).set(scopedAdmin).send({ ...operator, validDays: 45 }).expect(404);
  const created = (await api.post(path).set(scopedAdmin).send(operator).expect(201)).body.data;
  assert.equal(created.role, 'OPERATOR');
  assert.ok(!JSON.stringify(created).includes(operator.invitation));
  await api.post(path).set(scopedAdmin).send({ ...operator, invitation: token() }).expect(409);
  const factor = secret();
  await enroll('citizen@resq-demo.invalid', operator.invitation, factor).expect(401);
  await enroll(operatorEmail, operator.invitation, factor).expect(200);
  const session = (await login(operatorEmail, 'admin', totp(factor)).expect(200)).body.data;
  await api.get(path).set('Authorization', bearer(session.token)).expect(403);
  await api.patch(path + '/' + admin.id).set(scopedAdmin).send({ action: 'SUSPEND' }).expect(404);
  await api.patch(path + '/' + created.id).set(scopedAdmin).send({ action: 'SUSPEND' }).expect(200);
  await api.get(root + '/auth/me').set('Authorization', bearer(session.token)).expect(401);
  await login(operatorEmail, 'admin', totp(factor, 1)).expect(401);
  const recovery = token();
  await api.patch(path + '/' + created.id).set(scopedAdmin).send({ action: 'REENROLL', invitation: recovery }).expect(200);
  await db.privilegedAccess.update({ where: { userId: created.id }, data: { invitationExpires: new Date(Date.now() - 1000) } });
  await enroll(operatorEmail, recovery, secret()).expect(401);
  const renewed = token();
  await api.patch(path + '/' + created.id).set(scopedAdmin).send({ action: 'REENROLL', invitation: renewed }).expect(200);
  const newFactor = secret();
  await enroll(operatorEmail, renewed, newFactor).expect(200);
  await enroll(operatorEmail, recovery, factor).expect(401);
  const recovered = (await login(operatorEmail, 'admin', totp(newFactor)).expect(200)).body.data;
  await api.get(root + '/auth/me').set('Authorization', bearer(recovered.token)).expect(200);
  const stored = await db.privilegedAccess.findUniqueOrThrow({ where: { userId: created.id } });
  assert.equal(stored.invitationDigest, null);
  assert.notDeepEqual(Buffer.from(stored.factor!), decodeFactor(newFactor));
  const events = await db.privilegedAccessEvent.findMany({ where: { userId: created.id } });
  assert.deepEqual(new Set(events.map(event => event.action)), new Set(['INVITED', 'ENROLLED', 'MFA_SIGN_IN', 'SUSPEND', 'REENROLL']));
  assert.ok(events.filter(event => event.action === 'REENROLL').every(event => event.actor === admin.id));
  await assert.rejects(db.privilegedAccessEvent.delete({ where: { id: events[0].id } }));
  assert.ok(events.every(event => event.jurisdictionKey === jurisdiction));
  await db.privilegedAccessEvent.createMany({ data: [
    { userId: created.id, actor: admin.id, action: 'FORMER_SCOPE', jurisdictionKey: 'outside' },
    { userId: created.id, actor: admin.id, action: 'UNSCOPED_LEGACY' }
  ] });
  const activityPath = path + '/' + created.id + '/activity';
  await api.get(activityPath).set('Authorization', bearer(recovered.token)).expect(403);
  await api.get(path + '/' + admin.id + '/activity').set(scopedAdmin).expect(404);
  const scopedActivity = (await api.get(activityPath).set(scopedAdmin).expect(200)).body.data.items;
  assert.equal(scopedActivity.length, events.length);
  assert.ok(scopedActivity.every((event: object) => Object.keys(event).sort().join() === 'action,id,occurredAt'));
  assert.ok(scopedActivity.some((event: { action: string }) => event.action === 'MFA_SIGN_IN'));
  assert.equal(await db.privilegedAccessEvent.count({ where: { userId: created.id, action: 'HISTORY_VIEWED', jurisdictionKey: jurisdiction } }), 1);
  const team = await db.rescueTeam.findFirstOrThrow();
  await db.rescueTeam.update({ where: { id: team.id }, data: { jurisdictionKey: jurisdiction } });
  const responder = { ...operator, email: 'phase8-responder@example.invalid', role: 'RESPONDER',
    teamId: team.id, permissions: undefined, invitation: token() };
  await api.post(path).set(scopedAdmin).send({ ...responder, teamId: '00000000-0000-4000-8000-000000000001' }).expect(404);
  await api.post(path).set(scopedAdmin).send(responder).expect(201);
  const responderFactor = secret();
  await enroll(responder.email, responder.invitation, responderFactor).expect(200);
  await login(responder.email, 'admin', totp(responderFactor)).expect(403);
  const field = (await login(responder.email, 'rescue', totp(responderFactor)).expect(200)).body.data;
  await db.rescueTeam.update({ where: { id: team.id }, data: { jurisdictionKey: 'reassigned-fixture' } });
  await api.get(root + '/auth/me').set('Authorization', bearer(field.token)).expect(401);
  process.env.NODE_ENV = 'production';
  delete process.env.STAFF_MFA_ENFORCED;
  await login(operatorEmail, 'admin').expect(401);
  await api.get(root + '/auth/me').set('Authorization', bearer(recovered.token)).expect(200);
  await db.staffJurisdictionGrant.updateMany({ where: { userId: created.id }, data: { revokedAt: new Date() } });
  await api.get(root + '/auth/me').set('Authorization', bearer(recovered.token)).expect(401);
});

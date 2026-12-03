import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createCipheriv, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes, randomUUID, sign, verify, type KeyObject } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';

const json = (value: unknown) => Buffer.from(JSON.stringify(value));
const raw = (key: KeyObject, type: 'spki' | 'pkcs8' = 'spki') =>
  key.export({ format: 'der', type }).subarray(-32).toString('base64url');

test('authorized relay commits for the origin and returns the same signed receipt on replay', {
  skip: process.env.RUN_RELAY_MYSQL !== 'true', timeout: 30000,
}, async t => {
  const target = new URL(process.env.DATABASE_URL!);
  const socket = target.searchParams.get('socket')!;
  assert.equal(target.hostname, 'localhost');
  assert.equal(target.pathname, '/resq_faculty_demo');
  assert.match(socket, /^\/tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const [local] = await db.$queryRawUnsafe<{ offline: bigint; directory: string }[]>(
    'SELECT @@skip_networking AS offline, @@datadir AS directory');
  assert.equal(Number(local.offline), 1);
  assert.equal(await realpath(local.directory), await realpath(join(dirname(socket), 'data')));
  const accounts = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  const api = request(createApp({ prismaClient: db }));
  const login = async (name: string) => (await api.post('/api/v1/auth/login')
    .send({ email: name + '@resq-demo.invalid', password: accounts[name], surface: 'citizen' }).expect(200)).body.data;
  const [owner, gateway] = await Promise.all([login('citizen'), login('helper')]);
  const ids = ['origin', 'peer1', 'peer2', 'peer3', 'gateway'];
  const keys = ids.map(() => generateKeyPairSync('ed25519'));
  const encryption = generateKeyPairSync('x25519');
  const proof = generateKeyPairSync('ed25519');
  const previous = process.env.RESQ_RELAY_ENROLLMENT;
  t.after(() => {
    if (previous === undefined) delete process.env.RESQ_RELAY_ENROLLMENT;
    else process.env.RESQ_RELAY_ENROLLMENT = previous;
  });
  process.env.RESQ_RELAY_ENROLLMENT = JSON.stringify({
    gatewayId: 'fixture', encryptionSeed: raw(encryption.privateKey, 'pkcs8'), receiptSeed: raw(proof.privateKey, 'pkcs8'),
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    devices: ids.map((id, index) => ({ id, signingKey: raw(keys[index].publicKey),
      userId: id === 'gateway' ? gateway.user.id : owner.user.id, gateway: id === 'gateway' }))
  });
  const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
  const submit = (token: string, wire: unknown) => api.post('/api/v1/relay/reports').set(auth(token))
    .send({ device: 'gateway', envelope: json(wire).toString('base64url') });
  const lease = (await api.get('/api/v1/relay/enrollment/gateway').set(auth(gateway.token)).expect(200)).body.data;
  assert.equal(lease.gatewayKey, raw(encryption.publicKey));
  assert.equal(lease.receiptKey, raw(proof.publicKey));
  assert.equal(lease.encryptionSeed, undefined);
  await api.get('/api/v1/relay/enrollment/gateway').set(auth(owner.token)).expect(403);

  const id = randomUUID();
  const reported = Date.now() - 1000;
  const expire = reported + 86400000;
  const body = { id, clientSubmissionId: id, reportKind: 'QUICK_SOS', incidentType: 'OTHER', severity: 'UNKNOWN',
    description: 'Fixture offline distress', latitude: null, longitude: null,
    locationSource: 'LOCATION_UNAVAILABLE', createdAt: new Date(reported).toISOString() };
  const make = (created: number, expires: number, report = body, extraHop = false) => {
    const ephemeral = generateKeyPairSync('x25519');
    const aad = json(['resq-relay-payload-v1', id, created, expires, 'fixture', 'origin']);
    const secret = diffieHellman({ privateKey: ephemeral.privateKey, publicKey: encryption.publicKey });
    const key = Buffer.from(hkdfSync('sha256', secret, Buffer.alloc(0), aad, 32));
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(aad);
    const sealed = Buffer.concat([Buffer.from(raw(ephemeral.publicKey), 'base64url'),
      iv, cipher.update(json(report)), cipher.final(), cipher.getAuthTag()]);
    const header = [1, id, created, expires, 'fixture', sealed.toString('base64url'), 'origin'];
    const chain: [string, string][] = [];
    ids.forEach((device, index) => {
      chain.push([device, sign(null, json(['resq-relay-v1', ...header, chain, device]), keys[index].privateKey).toString('base64url')]);
    });
    if (extraHop) chain.push(chain.at(-1)!);
    return [...header, chain];
  };
  const dart = process.env.RESQ_RELAY_DART_BIN;
  const valid = dart ? JSON.parse(execFileSync(dart, [
    '--packages=.dart_tool/package_config.json', 'test/relay_wire_fixture.dart'
  ], {
    cwd: new URL('../../../mobile-app/', import.meta.url),
    input: json({ ids, seeds: keys.map(key => raw(key.privateKey, 'pkcs8')),
      gatewayKey: raw(encryption.publicKey), created: reported, body }),
    encoding: 'utf8', timeout: 15000,
  })) as unknown[] : make(reported, expire);
  await submit(owner.token, valid).expect(403);
  await submit(gateway.token, make(reported - 86400000, reported - 1)).expect(400);
  await submit(gateway.token, make(reported, expire, body, true)).expect(400);
  const tampered = [...valid];
  tampered[5] = randomBytes(100).toString('base64url');
  await submit(gateway.token, tampered).expect(400);
  assert.equal(await db.incidentReport.count({ where: { clientSubmissionId: id } }), 0);

  const first = (await submit(gateway.token, valid).expect(201)).body.data;
  const replay = (await submit(gateway.token, valid).expect(200)).body.data;
  assert.deepEqual(first, replay);
  assert.ok(verify(null, json(replay.receipt), proof.publicKey, Buffer.from(replay.signature, 'base64url')));
  const committed = await db.incidentReport.findUniqueOrThrow({ where: { clientSubmissionId: id } });
  assert.equal(committed.reporterId, owner.user.id);
  assert.equal(committed.createdAt.toISOString(), body.createdAt);
  assert.equal(committed.latitude, null);
  assert.equal(await db.incidentReport.count({ where: { clientSubmissionId: id } }), 1);
  await db.user.update({ where: { id: owner.user.id }, data: { isActive: false } });
  await submit(gateway.token, valid).expect(403);
  await db.user.update({ where: { id: owner.user.id }, data: { isActive: true } });
  await submit(gateway.token, make(reported, expire, { ...body, description: 'Conflicting fixture description' })).expect(409);
});

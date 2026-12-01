import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import request from 'supertest';
import { AccountLifecycleState, Prisma, PrismaClient } from '@prisma/client';
import { createApp } from '../../src/app.js';
import { createReadinessCheck } from '../../src/db/readiness.js';
import { AuthAbuseService } from '../../src/services/authAbuse.service.js';
import { createPendingVerificationChallenge, provePendingCitizenPassword, registerPendingCitizen, sendCitizenVerificationChallenge, verifyCitizenEmail } from '../../src/services/credential.service.js';
import type { VerificationEmailMessage } from '../../src/integrations/email/verificationEmailTransport.js';

test('A4 OD-24 contracts and atomicity on an approved disposable MySQL fixture', {
  skip: process.env.A4_RUN_LIVE_MYSQL !== '1' && 'Requires explicit A4 live MySQL opt-in',
  timeout: 35_000
}, async t => {
  const { NODE_ENV, DATABASE_URL, A4_APPROVED_MYSQL_SERVER_UUID, A4_APPROVED_MYSQL_DATADIR } = process.env;
  const target = DATABASE_URL && URL.canParse(DATABASE_URL) ? new URL(DATABASE_URL) : undefined;
  const socket = target?.searchParams.get('socket');
  const database = target?.pathname.slice(1);
  assert.ok(NODE_ENV === 'test' && target?.protocol === 'mysql:' && ['localhost', '127.0.0.1'].includes(target.hostname)
    && target.port && target.username === 'a4_fixture' && target.password && database && /^resqsafe_a4_(fresh|upgrade|recovery)$/.test(database)
    && A4_APPROVED_MYSQL_SERVER_UUID && /^[0-9a-f-]{36}$/i.test(A4_APPROVED_MYSQL_SERVER_UUID)
    && A4_APPROVED_MYSQL_DATADIR && /^\/private\/tmp\/resqsafe-a4-[a-z0-9-]+\/data\/$/.test(A4_APPROVED_MYSQL_DATADIR)
    && (!socket || socket === `${A4_APPROVED_MYSQL_DATADIR.slice(0, -5)}mysql.sock`)
    && [...target.searchParams.keys()].every(key => key === 'socket' || key === 'connection_limit'),
  'A4 requires an approved isolated test schema and server identity');
  const first = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
  const second = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
  const testKey = randomBytes(32);
  const abuse = new AuthAbuseService(testKey);
  const abuse2 = new AuthAbuseService(testKey);
  const registrationEnv = { A4_PUBLIC_REGISTRATION_ENABLED: 'true', A4_ABUSE_HMAC_KEY: testKey.toString('hex') };
  const password = 'A4 synthetic fixture password';
  const email = () => `${randomUUID()}@example.invalid`;

  try {
    const [identity] = await first.$queryRaw<{ db: string; uuid: string; datadir: string }[]>`
      SELECT DATABASE() AS db, @@server_uuid AS uuid, @@datadir AS datadir
    `.catch(() => { throw new Error('Could not verify authorized A4 MySQL target'); });
    assert.deepEqual(identity, { db: database, uuid: A4_APPROVED_MYSQL_SERVER_UUID, datadir: A4_APPROVED_MYSQL_DATADIR });
    assert.equal(await createReadinessCheck(() => first, undefined, true)(), true);
    await t.test('first-use source race, persistent denied attempts, and cleanup racing a fresh request', async () => {
      const source = '192.0.2.77';
      const decisions = await Promise.all(Array.from({ length: 12 }, (_, index) =>
        (index % 2 ? abuse : abuse2).countRegistration(index % 2 ? first : second, source)));
      assert.equal(decisions.filter(Boolean).length, 10);
      const keyDigest = createHmac('sha256', testKey).update('REGISTRATION_SOURCE\0').update(source).digest();
      const getBucket = () => first.authAbuseBucket.findUniqueOrThrow({ where: { scope_keyDigest: { scope: 'REGISTRATION_SOURCE', keyDigest } } });
      assert.equal(((await getBucket()).events as number[]).length, 10);
      await first.$executeRaw`UPDATE auth_abuse_buckets SET events = JSON_ARRAY(), expiresAt = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 2 HOUR)
        WHERE scope = 'REGISTRATION_SOURCE' AND keyDigest = ${keyDigest}`;
      const [allowed] = await Promise.all([abuse2.countRegistration(second, source), abuse.cleanup(first)]);
      assert.equal(allowed, true);
      assert.equal(((await getBucket()).events as number[]).length, 1);
    });

    await t.test('registration, duplicate, ownership and provider failure use the same receipt', async () => {
      const log = t.mock.method(console, 'error', () => {});
      const deliveryStarted = Promise.withResolvers<VerificationEmailMessage>();
      const resendStarted = Promise.withResolvers<VerificationEmailMessage>();
      const providerOutcome = Promise.withResolvers<void>();
      let deliveries = 0;
      const app = createApp({ prismaClient: first, registrationEnv, verificationEmailTransport: {
        async sendVerificationEmail(message) {
          deliveries++;
          deliveryStarted.resolve(message);
          await providerOutcome.promise;
        }
      } });
      const other = createApp({ prismaClient: second, registrationEnv, verificationEmailTransport: {
        async sendVerificationEmail(message) { deliveries++; resendStarted.resolve(message); }
      } });
      const mailbox = email();
      const body = { email: mailbox, password };
      const id = randomUUID();
      const register = await request(app).post('/api/v1/auth/register').set('x-request-id', id).send(body);
      assert.equal(register.status, 202);
      assert.deepEqual(register.body, { success: true, data: { message: 'Your request has been received. If verification is required, instructions will be sent when available.' }, requestId: id });
      assert.equal(register.headers['set-cookie'], undefined);
      const message = await deliveryStarted.promise;
      const credential = await first.userCredential.findUniqueOrThrow({ where: { emailLookupKey: Buffer.from(mailbox) }, include: { user: true, verificationChallenge: true } });
      assert.equal(credential.user.accountLifecycleState, AccountLifecycleState.PENDING_EMAIL_VERIFICATION);
      assert.equal(credential.user.isActive, false);
      assert.equal(credential.emailVerifiedAt, null);
      assert.match(credential.passwordHash ?? '', /^\$argon2id\$/);
      assert.ok(credential.verificationChallenge);
      providerOutcome.reject(new Error(`private ${message.token} ${message.to}`));
      for (const [route, payload] of [['register', body], ['resend-verification', { ...body, password: 'Another synthetic password' }],
        ['resend-verification', { ...body, email: email() }], ['resend-verification', body]] as const) {
        const response = await request(other).post(`/api/v1/auth/${route}`).set('x-request-id', id).send(payload);
        assert.equal(response.status, 202);
        assert.deepEqual(response.body, register.body);
      }
      assert.equal(deliveries, 1);
      assert.equal(await first.userCredential.count({ where: { emailLookupKey: Buffer.from(mailbox) } }), 1);
      assert.ok(await first.emailVerificationChallenge.findUnique({ where: { userId: credential.userId } }));
      assert.equal(log.mock.calls.length, 1);
      const event = String(log.mock.calls[0].arguments[0]);
      assert.equal(JSON.parse(event).requestId, id);
      assert.equal(event.includes(message.token) || event.includes(mailbox), false);

      const mailboxDigest = createHmac('sha256', testKey).update('VERIFICATION_MAILBOX\0').update(mailbox).digest();
      await first.$executeRaw`UPDATE auth_abuse_buckets SET events = JSON_ARRAY(
        CAST(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000 AS SIGNED) - 60000)
        WHERE scope = 'VERIFICATION_MAILBOX' AND keyDigest = ${mailboxDigest}`;
      const resend = await request(other).post('/api/v1/auth/resend-verification').set('x-request-id', id).send(body);
      assert.deepEqual(resend.body, register.body);
      const replacement = await resendStarted.promise;
      assert.notEqual(replacement.token, message.token);
      assert.equal(await verifyCitizenEmail(message.token, first), false);
      assert.equal(deliveries, 2);
    });

    await t.test('legacy NULL lifecycle can verify an existing challenge and remains ineligible for resend', async () => {
      const address = email();
      const { userId } = await registerPendingCitizen({ email: address, password }, first);
      await first.user.update({ where: { id: userId }, data: { accountLifecycleState: null } });
      assert.equal(await provePendingCitizenPassword(second, address, password), null);
      let token = '';
      await sendCitizenVerificationChallenge(userId, { prisma: first, transport: {
        async sendVerificationEmail(message) { token = message.token; }
      } });
      assert.ok(await verifyCitizenEmail(token, second));
      assert.equal(await first.emailVerificationChallenge.findUnique({ where: { userId } }), null);
      const verified = await first.user.findUniqueOrThrow({ where: { id: userId }, include: { credential: true } });
      assert.ok(verified.credential?.emailVerifiedAt);
      assert.equal(verified.accountLifecycleState, null);
      assert.equal(verified.isActive, false);
    });

    await t.test('untrusted forwarding cannot change the shared registration source', async () => {
      const env = { ...registrationEnv, A4_ABUSE_HMAC_KEY: randomBytes(32).toString('hex') };
      const transport = { async sendVerificationEmail() {} };
      const apps = [createApp({ prismaClient: first, registrationEnv: env, verificationEmailTransport: transport }),
        createApp({ prismaClient: second, registrationEnv: env, verificationEmailTransport: transport })];
      const results = await Promise.all(Array.from({ length: 12 }, (_, i) => request(apps[i % 2])
        .post('/api/v1/auth/register').set('X-Forwarded-For', `198.51.100.${i + 1}`).send({ invalid: true })));
      assert.equal(results.filter(result => result.status === 400).length, 10);
      assert.equal(results.filter(result => result.status === 429).length, 2);
    });

    await t.test('challenge failure rolls back quota, concurrent resend shares quota and serializes with verification and deactivation', async () => {
      const address = email();
      const { userId } = await registerPendingCitizen({ email: address, password }, first);
      const proof = await provePendingCitizenPassword(first, address, password);
      assert.ok(proof);
      const keyDigest = createHmac('sha256', testKey).update('VERIFICATION_MAILBOX\0').update(address).digest();
      const where = { scope_keyDigest: { scope: 'VERIFICATION_MAILBOX' as const, keyDigest } };
      const failure = new Error('Simulated rollback after quota and challenge writes');
      const wrapped = { $transaction: async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        first.$transaction(async tx => { await callback(tx); throw failure; }) } as unknown as PrismaClient;
      await assert.rejects(createPendingVerificationChallenge(wrapped, abuse, userId, randomUUID(), proof), failure);
      assert.equal(await first.authAbuseBucket.findUnique({ where }), null);
      assert.equal(await first.emailVerificationChallenge.findUnique({ where: { userId } }), null);

      const [left, right] = await Promise.all([createPendingVerificationChallenge(first, abuse, userId, randomUUID(), proof),
        createPendingVerificationChallenge(second, abuse2, userId, randomUUID(), proof)]);
      const challenge = left ?? right;
      assert.equal([left, right].filter(Boolean).length, 1);
      assert.ok(challenge);
      assert.equal(((await first.authAbuseBucket.findUniqueOrThrow({ where })).events as number[]).length, 1);
      // Age the synthetic window to exercise successful resend and the hour cap without waiting an hour.
      await first.$executeRaw`UPDATE auth_abuse_buckets SET events = JSON_ARRAY(
        CAST(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000 AS SIGNED) - 180000,
        CAST(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000 AS SIGNED) - 60000)
        WHERE scope = 'VERIFICATION_MAILBOX' AND keyDigest = ${keyDigest}`;
      const replacement = await createPendingVerificationChallenge(second, abuse2, userId, randomUUID(), proof);
      assert.ok(replacement);
      assert.notEqual(replacement.token, challenge.token);
      assert.equal(await verifyCitizenEmail(challenge.token, first), false);
      assert.equal(((await first.authAbuseBucket.findUniqueOrThrow({ where })).events as number[]).length, 3);
      const [verified, resend] = await Promise.all([verifyCitizenEmail(replacement.token, first),
        createPendingVerificationChallenge(second, abuse2, userId, randomUUID(), proof)]);
      assert.equal(verified, true);
      assert.equal(resend, null);
      const user = await first.user.findUniqueOrThrow({ where: { id: userId } });
      assert.equal(user.isActive, false);
      assert.equal(user.accountLifecycleState, AccountLifecycleState.VERIFIED_AWAITING_ACTIVATION);

      const other = await registerPendingCitizen({ email: email(), password }, first);
      const updated = Promise.withResolvers<void>();
      const allowCommit = Promise.withResolvers<void>();
      const deactivate = first.$transaction(async tx => {
        await tx.user.update({ where: { id: other.userId }, data: { accountLifecycleState: AccountLifecycleState.ADMIN_DEACTIVATED } });
        await tx.emailVerificationChallenge.deleteMany({ where: { userId: other.userId } });
        updated.resolve();
        await allowCommit.promise;
      });
      await updated.promise;
      const racingResend = createPendingVerificationChallenge(second, abuse2, other.userId, randomUUID());
      allowCommit.resolve();
      assert.equal(await racingResend, null);
      await deactivate;
      assert.equal(await first.emailVerificationChallenge.findUnique({ where: { userId: other.userId } }), null);
      // Both table CHECK constraints reject invalid state even outside the application.
      const isCheckViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError
        && error.code === 'P2010' && String(error.meta?.code) === '3819';
      await assert.rejects(first.$executeRaw`UPDATE users SET isActive = TRUE WHERE id = ${other.userId}`, isCheckViolation);
      await assert.rejects(first.$executeRaw`UPDATE auth_abuse_buckets SET events = JSON_ARRAY(1, 2, 3, 4)
        WHERE scope = 'VERIFICATION_MAILBOX' AND keyDigest = ${keyDigest}`, isCheckViolation);
    });
  } finally {
    await Promise.all([first.$disconnect(), second.$disconnect()]);
  }
});

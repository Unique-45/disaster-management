import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { AccountLifecycleState, Prisma, UserRole, type PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { attachSessionFixture, sessionToken } from './helpers/sessions.js';
import { generateToken, verifyToken } from '../src/utils/token.js';
import { optionalAuthenticate, requireAuth, authorize } from '../src/middleware/authenticate.js';
import { loadConfig, loadRegistrationConfig } from '../src/config/env.js';
import { hashPassword, verifyPassword } from '../src/utils/password.js';
import { registerPendingCitizen, sendCitizenVerificationChallenge, verifyCredential } from '../src/services/credential.service.js';
import type { VerificationEmailMessage, VerificationEmailTransport } from '../src/integrations/email/verificationEmailTransport.js';
import { citizenRegistrationSchema } from '../src/validators/auth.validator.js';
import { canonicalSource, evaluateAbuseWindow } from '../src/services/authAbuse.service.js';

test('Credential foundation hashes a password with the Argon2id profile and a fresh salt', async () => {
  const password = randomUUID();
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  const [, algorithm, version, parameters, firstSalt, digest] = first.split('$');
  const secondSalt = second.split('$')[4];

  assert.equal(algorithm, 'argon2id');
  assert.equal(version, 'v=19');
  assert.equal(parameters, 'm=65536,t=3,p=4');
  assert.equal(Buffer.from(firstSalt, 'base64').length, 16);
  assert.equal(Buffer.from(secondSalt, 'base64').length, 16);
  assert.equal(Buffer.from(digest, 'base64').length, 32);
  assert.ok(firstSalt !== secondSalt);
  assert.equal(first.includes(password), false);
  assert.equal(second.includes(password), false);
});

test('Credential foundation returns only a boolean for matching and non-matching passwords', async () => {
  const password = ` ${randomUUID()} 🔑 `;
  const storedHash = await hashPassword(password);

  assert.equal(await verifyPassword(password, storedHash), true);
  assert.equal(await verifyCredential(password, storedHash), true);
  assert.equal(await verifyCredential(randomUUID(), storedHash), false);
  assert.equal(await verifyCredential(password.trim(), storedHash), false);
});

test('Credential foundation rejects empty and invalid password input safely', async () => {
  const storedHash = await hashPassword(randomUUID());
  const invalidInputs = ['', undefined, null, 42, {}, '\uD800', '🔑'.repeat(257)];

  for (const input of invalidInputs) {
    await assert.rejects(hashPassword(input), { name: 'TypeError', message: 'Invalid password input' });
    assert.equal(await verifyCredential(input, storedHash), false);
  }
});

test('Credential foundation rejects missing, malformed and unsupported stored hashes safely', async () => {
  const password = randomUUID();
  const storedHash = await hashPassword(password);
  const invalidHashes = [
    undefined,
    null,
    42,
    '',
    'malformed',
    storedHash.slice(0, -1),
    storedHash.slice(0, -1) + '!',
    `${storedHash}\n`,
    storedHash.replace('argon2id', 'argon2i'),
    storedHash.replace('m=65536', 'm=99999')
  ];

  for (const invalidHash of invalidHashes) {
    assert.equal(await verifyCredential(password, invalidHash), false);
  }
});

const registration = { email: '  Citizen.Test+tag@EXAMPLE.INVALID  ', password: 'Synthetic password 🔑' };

function mockRegistrationDatabase(t: TestContext, credentialError?: Error) {
  const userId = randomUUID();
  const persisted = { users: 0, credentials: 0 };
  const createUser = t.mock.fn(async (_args: Pick<Prisma.UserCreateArgs, 'data' | 'select'>) => ({ id: userId }));
  const createCredential = t.mock.fn(async (_args: {
    data: Prisma.UserCredentialUncheckedCreateInput;
    select: Prisma.UserCredentialSelect;
  }) => {
    if (credentialError) throw credentialError;
    return { userId };
  });
  const tx = { user: { create: createUser }, userCredential: { create: createCredential } };
  const transaction = t.mock.fn(async (operation: (client: typeof tx) => Promise<{ userId: string }>) => {
    const beforeUsers = createUser.mock.callCount();
    const beforeCredentials = createCredential.mock.callCount();
    const result = await operation(tx);
    // Model Prisma's commit boundary. Writes are visible only after the callback succeeds.
    persisted.users += createUser.mock.callCount() - beforeUsers;
    persisted.credentials += createCredential.mock.callCount() - beforeCredentials;
    return result;
  });
  const prisma = { $transaction: transaction } as unknown as Pick<PrismaClient, '$transaction'>;
  return { prisma, userId, persisted, createUser, createCredential, transaction };
}

test('Citizen registration validates email and normalizes only surrounding spaces and the domain', () => {
  assert.deepEqual(citizenRegistrationSchema.parse(registration), {
    email: 'Citizen.Test+tag@example.invalid',
    password: registration.password
  });

  for (const email of [
    'missing-at.example.invalid',
    'citizen@@example.invalid',
    'citizen@example',
    'citizen..name@example.invalid',
    'citizen@-example.invalid',
    '"quoted"@example.invalid',
    'cítizen@example.invalid',
    'citizen@éxample.invalid',
    'person <citizen@example.invalid>',
    '\tcitizen@example.invalid',
    'citizen@example.invalid\r\n',
    'citizen\u0085@example.invalid'
  ]) {
    assert.equal(citizenRegistrationSchema.safeParse({ ...registration, email }).success, false);
  }
});

test('Citizen registration measures password length in Unicode scalars and UTF-8 bytes', () => {
  for (const [password, valid] of [
    ['a'.repeat(14), false],
    ['a'.repeat(15), true],
    ['🔑'.repeat(14), false],
    ['🔑'.repeat(15), true],
    ['🔑'.repeat(256), true],
    ['🔑'.repeat(256) + 'a', false],
    ['a'.repeat(1_024), true],
    ['a'.repeat(1_025), false],
    ['a'.repeat(15) + '\uD800', false]
  ] as const) {
    assert.equal(citizenRegistrationSchema.safeParse({ ...registration, password }).success, valid);
  }
});

test('Citizen registration rejects invalid values and caller-controlled identity or privilege before persistence', async (t) => {
  const { prisma, transaction } = mockRegistrationDatabase(t);
  const badInputs = [
    { ...registration, email: 'not-an-email' },
    { ...registration, password: 'too short' },
    { ...registration, role: 'ADMIN' },
    { ...registration, isActive: true },
    { ...registration, id: randomUUID() },
    { ...registration, userId: randomUUID() },
    { ...registration, emailVerifiedAt: new Date().toISOString() },
    { ...registration, privileges: ['ADMIN'] }
  ];

  for (const input of badInputs) {
    await assert.rejects(registerPendingCitizen(input, prisma), { code: 'VALIDATION_ERROR', statusCode: 400 });
  }
  assert.equal(transaction.mock.callCount(), 0);
});

test('Citizen registration writes an inactive citizen and an unverified hashed credential in one transaction', async (t) => {
  const db = mockRegistrationDatabase(t);
  const sign = t.mock.method(jwt, 'sign', () => assert.fail('Pending registration must not sign a JWT'));

  assert.deepEqual(await registerPendingCitizen(registration, db.prisma), { userId: db.userId });
  assert.equal(db.transaction.mock.callCount(), 1);
  assert.equal(db.createUser.mock.callCount(), 1);
  assert.equal(db.createCredential.mock.callCount(), 1);
  assert.deepEqual(db.createUser.mock.calls[0].arguments[0], {
    data: { role: UserRole.CITIZEN, isActive: false, accountLifecycleState: AccountLifecycleState.PENDING_EMAIL_VERIFICATION },
    select: { id: true }
  });

  const { data, select } = db.createCredential.mock.calls[0].arguments[0];
  const { passwordHash, ...identity } = data;
  assert.deepEqual(identity, {
    userId: db.userId,
    emailAddress: 'Citizen.Test+tag@example.invalid',
    emailLookupKey: Buffer.from('Citizen.Test+tag@example.invalid', 'ascii'),
    emailVerifiedAt: null
  });
  assert.deepEqual(select, { userId: true });
  assert.equal(typeof passwordHash, 'string');
  assert.notEqual(passwordHash, registration.password);
  assert.equal(await verifyPassword(registration.password, passwordHash), true);
  assert.deepEqual(db.persisted, { users: 1, credentials: 1 });
  assert.equal(sign.mock.callCount(), 0);
});

test('Citizen registration handles a duplicate canonical key without committing writes or exposing Prisma details', async (t) => {
  const duplicate = new Prisma.PrismaClientKnownRequestError('Private Prisma details', {
    code: 'P2002',
    clientVersion: '6.19.3',
    meta: { target: 'user_credentials_emailLookupKey_key' }
  });
  const db = mockRegistrationDatabase(t, duplicate);

  await assert.rejects(registerPendingCitizen(registration, db.prisma), {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Registration could not be completed.'
  });
  assert.equal(db.transaction.mock.callCount(), 1);
  assert.equal(db.createUser.mock.callCount(), 1);
  assert.equal(db.createCredential.mock.callCount(), 1);
  assert.deepEqual(db.persisted, { users: 0, credentials: 0 });
});

test('Citizen registration rolls back the pending user on a failed credential write and reports a safe error', async (t) => {
  const db = mockRegistrationDatabase(t, new Error('Private database failure details'));

  await assert.rejects(registerPendingCitizen(registration, db.prisma), {
    code: 'SERVICE_UNAVAILABLE',
    statusCode: 503,
    message: 'Registration could not be completed.'
  });
  assert.equal(db.transaction.mock.callCount(), 1);
  assert.equal(db.createUser.mock.callCount(), 1);
  assert.equal(db.createCredential.mock.callCount(), 1);
  assert.deepEqual(db.persisted, { users: 0, credentials: 0 });
});

test('Pending citizen registration is not exposed by the Express application', async () => {
  const app = createApp();
  for (const path of ['/api/auth/register', '/api/v1/auth/register']) {
    const response = await request(app).post(path).send(registration);
    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'NOT_FOUND');
  }
});

function mockVerificationDatabase(t: TestContext, {
  beforeCommit = async () => {},
  challengeError,
  eligible = true
}: { beforeCommit?: () => Promise<void>; challengeError?: Error; eligible?: boolean } = {}) {
  const userId = randomUUID();
  const emailAddress = 'Citizen.Test+tag@example.invalid';
  type StoredChallenge = { userId: string; tokenDigest: Uint8Array; expiresAt: Date };
  const persisted: { challenge?: StoredChallenge } = {};
  let pendingChallenge: typeof persisted.challenge;
  const findCredential = t.mock.fn(async (_args: Prisma.UserCredentialFindUniqueOrThrowArgs) => {
    if (!eligible) throw new Error(`No eligible credential for ${userId}`);
    return { emailAddress };
  });
  const upsert = t.mock.fn(async (args: {
    where: { userId: string };
    create: StoredChallenge;
    update: Omit<StoredChallenge, 'userId'>;
    select: { userId: true };
  }) => {
    if (challengeError) throw challengeError;
    pendingChallenge = persisted.challenge ? { ...persisted.challenge, ...args.update } : args.create;
    return { userId };
  });
  const tx = { userCredential: { findUniqueOrThrow: findCredential }, emailVerificationChallenge: { upsert } };
  const transaction = t.mock.fn(async (callback: (client: typeof tx) => Promise<string>, _options?: unknown) => {
    const email = await callback(tx);
    await beforeCommit();
    persisted.challenge = pendingChallenge;
    return email;
  });
  return { userId, emailAddress, persisted, transaction, findCredential, upsert,
    prisma: { $transaction: transaction } as unknown as Pick<PrismaClient, '$transaction'> };
}

test('Citizen email challenge persists only a purpose-bound digest and replaces it on a retry', async (t) => {
  const now = Date.UTC(2026, 11, 1, 10);
  t.mock.method(Date, 'now', () => now);
  const info = t.mock.method(console, 'info', () => {});
  const sign = t.mock.method(jwt, 'sign', () => assert.fail('Verification delivery must not sign a JWT'));
  const db = mockVerificationDatabase(t);
  const send = t.mock.fn(async (_message: VerificationEmailMessage) => {});
  const transport: VerificationEmailTransport = { sendVerificationEmail: send };

  assert.equal(await sendCitizenVerificationChallenge(db.userId, { prisma: db.prisma, transport }), undefined);
  assert.equal(await sendCitizenVerificationChallenge(db.userId, { prisma: db.prisma, transport, lifetimeMs: 90_000 }), undefined);

  assert.deepEqual(db.findCredential.mock.calls[0].arguments[0], {
    where: { userId: db.userId, emailVerifiedAt: null, passwordHash: { not: null },
      user: { is: { role: UserRole.CITIZEN, isActive: false } } },
    select: { emailAddress: true }
  });
  assert.equal(db.transaction.mock.callCount(), 2);
  for (const { arguments: [, options] } of db.transaction.mock.calls) {
    assert.deepEqual(options, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
  assert.equal(db.upsert.mock.callCount(), 2);
  assert.equal(send.mock.callCount(), 2);
  const messages = send.mock.calls.map(call => call.arguments[0]);
  for (const [index, message] of messages.entries()) {
    const write = db.upsert.mock.calls[index].arguments[0];
    const expiry = new Date(now + (index === 0 ? 30 * 60 * 1_000 : 90_000));
    const digest = createHash('sha256').update(`resqsafe360:citizen-email-verification:v1\0${message.token}`).digest();
    const otherPurpose = createHash('sha256').update(`resqsafe360:password-reset:v1\0${message.token}`).digest();
    assert.match(message.token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Buffer.from(message.token, 'base64url').length, 32);
    assert.deepEqual(message, { to: db.emailAddress, token: message.token, expiresAt: expiry, correlationId: message.correlationId });
    assert.notDeepEqual(digest, otherPurpose);
    assert.deepEqual(write, { where: { userId: db.userId }, create: { userId: db.userId, tokenDigest: digest, expiresAt: expiry },
      update: { tokenDigest: digest, expiresAt: expiry }, select: { userId: true } });
    const log = info.mock.calls[index].arguments[0];
    assert.deepEqual(JSON.parse(log), { event: 'verification_email_accepted', correlationId: message.correlationId });
    assert.equal(log.includes(message.token) || log.includes(message.to), false);
  }
  assert.notEqual(messages[0].token, messages[1].token);
  assert.notEqual(messages[0].correlationId, messages[1].correlationId);
  assert.deepEqual(db.persisted.challenge, db.upsert.mock.calls[1].arguments[0].create);
  assert.equal(sign.mock.callCount(), 0);
});

test('Citizen email delivery waits until the challenge transaction commits', async (t) => {
  t.mock.method(console, 'info', () => {});
  const commit = Promise.withResolvers<void>();
  const writesFinished = Promise.withResolvers<void>();
  const db = mockVerificationDatabase(t, { beforeCommit: () => { writesFinished.resolve(); return commit.promise; } });
  const send = t.mock.fn(async (_message: VerificationEmailMessage) => {
    assert.ok(db.persisted.challenge);
  });
  const delivery = sendCitizenVerificationChallenge(db.userId, { prisma: db.prisma, transport: { sendVerificationEmail: send } });
  await Promise.race([writesFinished.promise, delivery]);
  assert.equal(db.upsert.mock.callCount(), 1);
  assert.equal(send.mock.callCount(), 0);
  commit.resolve();
  await delivery;
  assert.equal(send.mock.callCount(), 1);
});

const verificationUnavailable = {
  statusCode: 503,
  code: 'VERIFICATION_DELIVERY_UNAVAILABLE',
  message: 'Verification email is temporarily unavailable.',
  details: []
};

test('Citizen email delivery never runs after a write or commit failure or for an ineligible user', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const send = t.mock.fn(async (_message: VerificationEmailMessage) => assert.fail('Unexpected delivery'));
  const privateError = new Error('private Prisma detail containing account@example.invalid');

  for (const options of [{ challengeError: privateError }, { beforeCommit: async () => { throw privateError; } }, { eligible: false }]) {
    const db = mockVerificationDatabase(t, options);
    await assert.rejects(sendCitizenVerificationChallenge(db.userId, { prisma: db.prisma, transport: { sendVerificationEmail: send } }),
      verificationUnavailable);
    assert.equal(db.persisted.challenge, undefined);
    if (options.eligible === false) assert.equal(db.upsert.mock.callCount(), 0);
  }
  assert.equal(send.mock.callCount(), 0);
  assert.equal(log.mock.callCount(), 3);
  for (const { arguments: [entry] } of log.mock.calls) {
    assert.match(entry, /"reason":"challenge_persistence_failed"/);
    assert.equal(entry.includes('account@example.invalid'), false);
  }
});

test('Citizen email provider rejection is sanitized and leaves only the committed challenge', async (t) => {
  const errorLog = t.mock.method(console, 'error', () => {});
  const info = t.mock.method(console, 'info', () => {});
  const db = mockVerificationDatabase(t);
  const send = t.mock.fn(async ({ token, to }: VerificationEmailMessage) => {
    throw new Error(`Provider rejected ${to} https://example.invalid/verify?token=${token}`);
  });
  await assert.rejects(sendCitizenVerificationChallenge(db.userId, { prisma: db.prisma, transport: { sendVerificationEmail: send } }),
    (error: Error) => {
      const { token, to } = send.mock.calls[0].arguments[0];
      assert.match(error.message, /^Verification email is temporarily unavailable\.$/);
      assert.equal((error as Error & { code?: string }).code, verificationUnavailable.code);
      assert.equal(error.cause, undefined);
      for (const secret of [token, to, 'https://example.invalid/verify']) {
        assert.equal(JSON.stringify(error).includes(secret) || error.message.includes(secret), false);
      }
      return true;
    });
  const { token, to, correlationId } = send.mock.calls[0].arguments[0];
  assert.ok(db.persisted.challenge);
  assert.equal(info.mock.callCount(), 0);
  assert.deepEqual(JSON.parse(errorLog.mock.calls[0].arguments[0]), {
    event: 'verification_email_unavailable', correlationId, reason: 'provider_delivery_failed'
  });
  for (const secret of [token, to, 'https://example.invalid/verify']) {
    assert.equal(errorLog.mock.calls[0].arguments[0].includes(secret), false);
  }
});

test('Missing SMTP transport fails closed without writing any challenge', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const db = mockVerificationDatabase(t);
  await assert.rejects(sendCitizenVerificationChallenge(db.userId, { prisma: db.prisma }), verificationUnavailable);
  assert.equal(db.transaction.mock.callCount(), 0);
  assert.match(log.mock.calls[0].arguments[0], /"reason":"transport_unconfigured"/);
});

test('Public registration, resend, and legacy or versioned auth aliases outside A3 stay unavailable', async () => {
  const app = createApp();
  const token = 'synthetic-verification-token';
  for (const path of [
    '/api/auth/register', '/api/v1/auth/register', '/api/auth/resend-verification',
    '/api/v1/auth/resend-verification', '/api/auth/verify-email', '/api/v1/auth/token'
  ]) {
    const response = await request(app).post(path).send({ token });
    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'NOT_FOUND');
    assert.equal(response.text.includes(token), false);
    assert.equal(response.headers['set-cookie'], undefined);
  }
  assert.equal((await request(app).get('/api/v1/auth/me')).status, 401);
});

const verifyEmailPath = '/api/v1/auth/verify-email';
const unavailableChallenge = {
  code: 'VERIFICATION_CHALLENGE_UNAVAILABLE', message: 'The verification challenge cannot be used.', details: []
};

function mockChallengeConsumption(t: TestContext, {
  purpose = 'citizen-email-verification',
  expiresAt = new Date(Date.now() + 60_000),
  verifiedAt = null as Date | null,
  lifecycle = null as AccountLifecycleState | null,
  afterRead = async () => {},
  beforeCommit = async () => {}
} = {}) {
  const token = randomBytes(32).toString('base64url');
  const tokenDigest = createHash('sha256').update(`resqsafe360:${purpose}:v1\0${token}`).digest();
  const userId = randomUUID();
  const account = { id: userId, role: UserRole.CITIZEN, isActive: false, accountLifecycleState: lifecycle };
  const db = { account, credential: { emailVerifiedAt: verifiedAt }, challengePresent: true };
  let claimed = false;
  type Transaction = (tx: Pick<Prisma.TransactionClient, 'emailVerificationChallenge' | 'userCredential'>) => Promise<boolean>;
  const transaction = t.mock.fn(async (callback: Transaction) => {
    let consume = false;
    let pendingVerification: Date | undefined;
    let pendingLifecycle: AccountLifecycleState | undefined;
    const tx = {
      $queryRaw: async (sql: TemplateStringsArray, id: string) => {
        assert.match(sql.join(''), /FROM "?users"? WHERE "?id"? = .*FOR UPDATE/);
        assert.equal(id, userId);
        return [db.account];
      },
      user: { updateMany: async ({ where, data }: Prisma.UserUpdateManyArgs) => {
        assert.deepEqual(where, { id: userId, accountLifecycleState: 'PENDING_EMAIL_VERIFICATION', isActive: false, role: 'CITIZEN' });
        assert.deepEqual(data, { accountLifecycleState: 'VERIFIED_AWAITING_ACTIVATION' });
        pendingLifecycle = AccountLifecycleState.VERIFIED_AWAITING_ACTIVATION;
        return { count: 1 };
      } },
      emailVerificationChallenge: {
        findUnique: async ({ where, select }: Prisma.EmailVerificationChallengeFindUniqueArgs) => {
          assert.deepEqual(select, { userId: true });
          const result = db.challengePresent && Buffer.from(where.tokenDigest ?? []).equals(tokenDigest) ? { userId } : null;
          await afterRead();
          return result;
        },
        deleteMany: async ({ where }: { where: { userId: string; tokenDigest: Buffer; expiresAt: { gt: Date } } }) => {
          assert.equal(where.userId, userId);
          assert.deepEqual(where.tokenDigest, tokenDigest);
          if (!db.challengePresent || claimed || expiresAt <= where.expiresAt.gt) return { count: 0 };
          claimed = consume = true;
          return { count: 1 };
        }
      },
      userCredential: {
        updateMany: async ({ where, data }: Prisma.UserCredentialUpdateManyArgs) => {
          assert.deepEqual(where, { userId, emailVerifiedAt: null, passwordHash: { not: null },
            user: { is: { role: UserRole.CITIZEN, isActive: false } } });
          assert.ok(consume);
          if (db.credential.emailVerifiedAt !== null) return { count: 0 };
          assert.ok(data.emailVerifiedAt instanceof Date);
          assert.deepEqual(Object.keys(data), ['emailVerifiedAt']);
          pendingVerification = data.emailVerifiedAt;
          return { count: 1 };
        }
      }
    } as unknown as Parameters<Transaction>[0];
    try {
      const result = await callback(tx);
      await beforeCommit();
      if (consume) db.challengePresent = false;
      if (pendingVerification) db.credential.emailVerifiedAt = pendingVerification;
      if (pendingLifecycle) db.account.accountLifecycleState = pendingLifecycle;
      return result;
    } finally {
      if (consume) claimed = false;
    }
  });
  return { token, tokenDigest, db, transaction, app: createApp({ prismaClient: { $transaction: transaction } as unknown as PrismaClient }) };
}

test('Versioned email verification commits the proof once and keeps the account inactive without a session', async (t) => {
  const info = t.mock.method(console, 'info', () => {});
  const sign = t.mock.method(jwt, 'sign', () => assert.fail('Email verification must not sign a JWT'));
  const f = mockChallengeConsumption(t);
  const requestId = randomUUID();
  const response = await request(f.app).post(verifyEmailPath).set('x-request-id', requestId).send({ token: f.token });
  assert.equal(response.status, 200);
  assert.equal(response.headers['x-request-id'], requestId);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(response.headers['set-cookie'], undefined);
  assert.deepEqual(response.body, { success: true, data: { emailVerified: true }, requestId });
  assert.ok(f.db.credential.emailVerifiedAt instanceof Date);
  assert.equal(f.db.challengePresent, false);
  assert.equal(f.db.account.isActive, false);
  assert.equal(f.db.account.accountLifecycleState, null);
  assert.equal(sign.mock.callCount(), 0);
  const log = JSON.parse(info.mock.calls[0].arguments[0]);
  assert.deepEqual(log, { event: 'citizen_email_verification', time: log.time, outcome: 'verified', requestId });

  const retry = await request(f.app).post(verifyEmailPath).send({ token: f.token });
  assert.equal(retry.status, 409);
  assert.deepEqual(retry.body.error, unavailableChallenge);
  assert.equal(retry.body.requestId, retry.headers['x-request-id']);
  for (const value of [f.token, f.tokenDigest.toString('hex'), f.tokenDigest.toString('base64url')]) {
    assert.equal(response.text.includes(value) || retry.text.includes(value), false);
    assert.equal(info.mock.calls.some(call => String(call.arguments[0]).includes(value)), false);
  }
});

test('Versioned email verification rejects malformed and extra fields before any database operation', async (t) => {
  const info = t.mock.method(console, 'info', () => {});
  const f = mockChallengeConsumption(t);
  for (const input of [{}, { token: null }, { token: 'short' }, { token: `${f.token}=` }, { token: `${f.token} ` },
    { token: `+${f.token.slice(1)}` }, { token: `${f.token.slice(0, -1)}B` }, { token: f.token, userId: f.db.account.id }]) {
    const response = await request(f.app).post(verifyEmailPath).send(input);
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'INVALID_VERIFICATION_TOKEN');
    assert.equal(response.text.includes(f.token), false);
  }
  assert.equal(f.transaction.mock.callCount(), 0);
  assert.equal(info.mock.calls.some(call => String(call.arguments[0]).includes(f.token)), false);
});

test('Unusable challenges return the same conflict and leave persisted state untouched', async (t) => {
  t.mock.method(console, 'info', () => {});
  for (const options of [{ purpose: 'password-reset' }, { expiresAt: new Date() }, { verifiedAt: new Date() }, {}]) {
    const f = mockChallengeConsumption(t, options);
    const token = Object.keys(options).length === 0 ? randomBytes(32).toString('base64url') : f.token;
    const response = await request(f.app).post(verifyEmailPath).send({ token });
    assert.equal(response.status, 409);
    assert.deepEqual(response.body.error, unavailableChallenge);
    assert.equal(f.db.challengePresent, true);
    assert.equal(f.db.credential.emailVerifiedAt, options.verifiedAt ?? null);
    assert.equal(f.db.account.isActive, false);
  }
});

test('Simultaneous requests sharing a read cannot both consume and verify the same challenge', async (t) => {
  t.mock.method(console, 'info', () => {});
  const readsComplete = Promise.withResolvers<void>();
  let readers = 0;
  const f = mockChallengeConsumption(t, { afterRead: async () => {
    if (++readers === 2) readsComplete.resolve();
    await readsComplete.promise;
  } });
  const verify = () => request(f.app).post(verifyEmailPath).send({ token: f.token }).timeout(4000);
  const results = await Promise.all([verify(), verify()]);
  assert.equal(readers, 2);
  assert.deepEqual(results.map(response => response.status).sort(), [200, 409]);
  assert.equal(f.db.challengePresent, false);
  assert.ok(f.db.credential.emailVerifiedAt instanceof Date);
});

test('A failed verification transaction rolls back both changes and omits private details from the response and log', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const requestId = 'verification-commit-failure';
  let shouldFail = true;
  const f = mockChallengeConsumption(t, { beforeCommit: async () => {
    if (shouldFail) throw new Error(`private details ${f.token} ${f.tokenDigest.toString('hex')}`);
  } });
  const response = await request(f.app).post(verifyEmailPath).set('x-request-id', requestId).send({ token: f.token });
  assert.equal(response.status, 503);
  assert.equal(response.headers['x-request-id'], requestId);
  assert.deepEqual(response.body, { success: false,
    error: { code: 'SERVICE_UNAVAILABLE', message: 'Email verification is temporarily unavailable.', details: [] }, requestId });
  assert.equal(f.db.challengePresent, true);
  assert.equal(f.db.credential.emailVerifiedAt, null);
  const entry = String(log.mock.calls[0].arguments[0]);
  assert.equal(JSON.parse(entry).requestIdSha256, createHash('sha256').update(requestId).digest('hex'));
  for (const value of [f.token, f.tokenDigest.toString('hex'), 'private details']) {
    assert.equal(response.text.includes(value) || entry.includes(value), false);
  }
  shouldFail = false;
  t.mock.method(console, 'info', () => {});
  const retry = await request(f.app).post(verifyEmailPath).send({ token: f.token });
  assert.equal(retry.status, 200);
  assert.equal(f.db.challengePresent, false);
});

test('A3 moves explicitly pending citizens to verified-awaiting-activation without activation', async (t) => {
  t.mock.method(console, 'info', () => {});
  const f = mockChallengeConsumption(t, { lifecycle: AccountLifecycleState.PENDING_EMAIL_VERIFICATION });
  const response = await request(f.app).post(verifyEmailPath).send({ token: f.token });
  assert.equal(response.status, 200);
  assert.equal(f.db.account.accountLifecycleState, AccountLifecycleState.VERIFIED_AWAITING_ACTIVATION);
  assert.equal(f.db.account.isActive, false);
  const deactivated = mockChallengeConsumption(t, { lifecycle: AccountLifecycleState.ADMIN_DEACTIVATED });
  assert.equal((await request(deactivated.app).post(verifyEmailPath).send({ token: deactivated.token })).status, 409);
  assert.equal(deactivated.db.challengePresent, true);
});

test('OD-24 windows use exact rolling boundaries and retain denied source attempts', () => {
  const now = 5_000_000;
  const source = Array.from({ length: 10 }, (_, index) => now - 900_000 + index);
  assert.equal(evaluateAbuseWindow('REGISTRATION_SOURCE', source, now - 1).allowed, false);
  const denied = evaluateAbuseWindow('REGISTRATION_SOURCE', source, now - 1);
  assert.equal(denied.events.at(-1), now - 1);
  assert.equal(evaluateAbuseWindow('REGISTRATION_SOURCE', source, now).allowed, true);
  assert.equal(evaluateAbuseWindow('VERIFICATION_MAILBOX', [now - 59_999], now).allowed, false);
  assert.equal(evaluateAbuseWindow('VERIFICATION_MAILBOX', [now - 60_000], now).allowed, true);
  assert.equal(evaluateAbuseWindow('VERIFICATION_MAILBOX', [now - 3_599_999, now - 120_000, now - 60_000], now).allowed, false);
  assert.equal(evaluateAbuseWindow('VERIFICATION_MAILBOX', [now - 3_600_000, now - 120_000, now - 60_000], now).allowed, true);
});

const enabledRegistrationEnv = { A4_PUBLIC_REGISTRATION_ENABLED: 'true', A4_ABUSE_HMAC_KEY: '01'.repeat(32) };
const inertDelivery: VerificationEmailTransport = { async sendVerificationEmail() {} };

test('A4 registers routes only with an explicit flag, valid shared configuration and an injected transport', async (t) => {
  t.mock.method(console, 'error', () => {});
  const ready = async () => true;
  const disabled = createApp({ registrationEnv: {}, verificationEmailTransport: inertDelivery, readinessCheck: ready });
  assert.equal((await request(disabled).get('/api/ready')).headers['x-a4-readiness'], 'disabled');
  assert.equal((await request(disabled).post('/api/v1/auth/resend-verification').send({})).status, 404);
  for (const [registrationEnv, transport, expected] of [
    [enabledRegistrationEnv, undefined, 'transport_unavailable'],
    [{ A4_PUBLIC_REGISTRATION_ENABLED: 'true' }, inertDelivery, 'invalid_hmac'],
    [{ ...enabledRegistrationEnv, A4_TRUSTED_PROXIES: '0.0.0.0/0' }, inertDelivery, 'invalid_proxy_configuration']
  ] as const) {
    const app = createApp({ registrationEnv, verificationEmailTransport: transport, readinessCheck: ready });
    assert.equal((await request(app).post('/api/v1/auth/register').send({})).status, 404);
    const result = await request(app).get('/api/ready');
    assert.equal(result.status, 503);
    assert.equal(result.headers['x-a4-readiness'], expected);
    assert.equal(result.text.includes(enabledRegistrationEnv.A4_ABUSE_HMAC_KEY), false);
  }
  assert.equal(loadRegistrationConfig({ A4_TRUSTED_PROXIES: '' }).validProxies, true);
  assert.equal(canonicalSource('::ffff:127.0.0.1'), '127.0.0.1');
  assert.equal(canonicalSource('2001:0DB8:0:0:0:0:0:1'), '2001:db8::1');
  assert.equal(canonicalSource('not-an-address'), undefined);
  const app = createApp({ registrationEnv: enabledRegistrationEnv, verificationEmailTransport: inertDelivery, readinessCheck: async () => false });
  assert.equal((await request(app).get('/api/ready')).headers['x-a4-readiness'], 'database_or_schema_unavailable');
  assert.equal((await request(app).post('/api/v1/auth/resend-verification').send({})).status, 503);
});

test('A4 fails closed on a shared limiter write failure after a successful readiness check', async (t) => {
  const logged = t.mock.method(console, 'error', () => {});
  const sendVerificationEmail = t.mock.fn(async () => {});
  const $transaction = t.mock.fn(async () => { throw new Error('private database detail'); });
  const app = createApp({ prismaClient: { $transaction } as unknown as PrismaClient, registrationEnv: enabledRegistrationEnv,
    verificationEmailTransport: { sendVerificationEmail }, readinessCheck: async () => true });
  const result = await request(app).post('/api/v1/auth/register').send(registration);
  assert.equal(result.status, 503);
  assert.equal(result.text.includes('private database detail'), false);
  assert.equal($transaction.mock.callCount(), 1);
  assert.equal(sendVerificationEmail.mock.callCount(), 0);
  assert.equal(String(logged.mock.calls[0].arguments[0]).includes('private database detail'), false);
});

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
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      JWT_SECRET: 'too-short'
    }),
    /JWT_SECRET must be at least 32 characters long in production mode/
  );

  assert.throws(
    () => loadConfig({
      NODE_ENV: 'production',
      PORT: '3000',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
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
  const app = attachSessionFixture(createApp());
  const user = {
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.ADMIN,
    displayName: 'Super Admin'
  };
  const token = sessionToken(user);

  const response = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data.user.id, user.id);
  assert.equal(response.body.data.user.role, UserRole.ADMIN);
  assert.equal(response.body.data.user.displayName, user.displayName);
});

test('Auth: POST /api/auth/token is retired without a lookup or signature for every UUID input', async (t) => {
  const activeId = '00000000-0000-4000-8000-000000000001';
  const inactiveId = '00000000-0000-4000-8000-000000000002';
  const unknownId = '00000000-0000-4000-8000-000000000003';
  const findUser = t.mock.fn(async ({ where }: { where: { id: string } }) => {
    if (where.id === activeId) return { id: activeId, role: UserRole.ADMIN, isActive: true };
    if (where.id === inactiveId) return { id: inactiveId, role: UserRole.CITIZEN, isActive: false };
    return null;
  });
  const findCredential = t.mock.fn(() => assert.fail('Credential lookup on retired endpoint'));
  const databaseOperation = t.mock.fn(() => assert.fail('Database operation on retired endpoint'));
  const sign = t.mock.method(jwt, 'sign', () => assert.fail('JWT signing on retired endpoint'));
  const prismaClient = {
    user: { findUnique: findUser },
    userCredential: { findUnique: findCredential },
    $queryRaw: databaseOperation,
    $executeRaw: databaseOperation,
    $transaction: databaseOperation
  } as unknown as PrismaClient;
  const app = createApp({ prismaClient });
  const requestId = 'auth-retirement-test';
  const retirementError = {
    code: 'AUTH_ENDPOINT_RETIRED',
    message: 'This authentication endpoint has been retired.',
    details: []
  };

  const inputs = [
    { userId: activeId },
    { userId: inactiveId },
    { userId: unknownId },
    { userId: 'invalid-uuid' },
    { userId: activeId, role: 'ADMIN' },
    {}
  ];

  for (const input of inputs) {
    const response = await request(app).post('/api/auth/token').set('x-request-id', requestId).send(input);
    assert.equal(response.status, 410);
    assert.equal(response.headers['x-request-id'], requestId);
    assert.equal(response.headers['set-cookie'], undefined);
    assert.deepEqual(response.body, { success: false, error: retirementError, requestId });
  }

  assert.equal(findUser.mock.callCount(), 0);
  assert.equal(findCredential.mock.callCount(), 0);
  assert.equal(databaseOperation.mock.callCount(), 0);
  assert.equal(sign.mock.callCount(), 0);

  // The default app mounts the same retired route and still generates a request ID.
  const response = await request(createApp()).post('/api/auth/token').send({ userId: activeId });
  assert.equal(response.status, 410);
  assert.match(response.headers['x-request-id'], /^[0-9a-f-]{36}$/i);
  assert.equal(response.headers['set-cookie'], undefined);
  assert.deepEqual(response.body, {
    success: false,
    error: retirementError,
    requestId: response.headers['x-request-id']
  });
  assert.equal(sign.mock.callCount(), 0);
});

test('Auth: Role-based authorization rejects CITIZEN on OPERATOR/ADMIN endpoints with 403 FORBIDDEN', async () => {
  const testApp = attachSessionFixture(express());
  testApp.use(express.json());
  testApp.get('/test-operator', optionalAuthenticate, requireAuth, authorize(UserRole.OPERATOR, UserRole.ADMIN), (_req, res) => {
    res.json({ success: true, allowed: true });
  });

  const citizenToken = sessionToken({
    id: '00000000-0000-0000-0000-000000000003',
    role: UserRole.CITIZEN,
    displayName: 'Citizen Jane'
  });

  const operatorToken = sessionToken({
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

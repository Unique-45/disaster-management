import test from 'node:test';
import assert from 'node:assert/strict';
import { createFcmSender } from '../src/integrations/push/fcm.js';

const token = 'synthetic-provider-binding-01';
const auth = async () => 'synthetic-access-token';
const future = () => new Date(Date.now() + 600_000);

test('FCM adapter sends a generic wake-up and reports provider acceptance only', async () => {
  const expiry = future();
  const send = createFcmSender('resq-staging', auth, async (url, init) => {
    assert.equal(url, 'https://fcm.googleapis.com/v1/projects/resq-staging/messages:send');
    const { android, ...message } = JSON.parse(String(init?.body)).message;
    assert.equal(android.priority, 'normal');
    assert.match(android.ttl, /^\d+s$/);
    assert.ok(Number.parseInt(android.ttl) <= 600 && Number.parseInt(android.ttl) > 0);
    assert.deepEqual(message, {
      token, data: { type: 'INBOX_CHANGED' },
      apns: {
        headers: { 'apns-priority': '5', 'apns-push-type': 'background',
          'apns-expiration': String(Math.floor(expiry.getTime() / 1000)) },
        payload: { aps: { 'content-available': 1 } },
      },
    });
    return Response.json({ name: 'projects/resq-staging/messages/fixture' });
  });
  assert.deepEqual(await send(token, expiry), { state: 'PROVIDER_ACCEPTED', providerMessageId: 'projects/resq-staging/messages/fixture' });
  assert.throws(() => createFcmSender('../invalid', auth));
});

test('FCM adapter distinguishes unregistered, rate limited, rejected and uncertain sends', async () => {
  const cases = [
    [Response.json({ error: { details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError',
      errorCode: 'UNREGISTERED' }] } }, { status: 404 }), { state: 'INVALID_DESTINATION' }],
    [Response.json({}, { status: 401 }), { state: 'REJECTED' }],
    [Response.json({}, { status: 429, headers: { 'Retry-After': '120' } }), { state: 'RETRY_PENDING', retryAfterSeconds: 120 }],
    [Response.json({}, { status: 503 }), { state: 'RETRY_PENDING', retryAfterSeconds: 60 }],
    [Response.json({}, { status: 500 }), { state: 'UNCONFIRMED' }],
    [Response.json({}), { state: 'UNCONFIRMED' }]
  ] as const;
  for (const [response, expected] of cases) {
    assert.deepEqual(await createFcmSender('resq-staging', auth, async () => response)(token, future()), expected);
  }
  const unavailable = createFcmSender('resq-staging', auth, async () => { throw new DOMException('Timeout', 'TimeoutError'); });
  assert.deepEqual(await unavailable(token, future()), { state: 'UNCONFIRMED' });
  assert.deepEqual(await unavailable('bad', future()), { state: 'INVALID_DESTINATION' });
});

test('Android FCM sends only opaque receipt identifiers and a bounded Android wake-up', async () => {
  const expiry = future();
  const receipt = { bindingId: 'binding-fixture', noticeId: 'notice-fixture', attemptId: 'attempt-fixture' };
  const send = createFcmSender('disaster-management-app1', auth, async (_url, init) => {
    const { android, ...message } = JSON.parse(String(init?.body)).message;
    assert.equal(android.priority, 'high');
    assert.equal(android.restricted_package_name, 'com.disastermanagement.mobile_app');
    assert.ok(Number.parseInt(android.ttl) <= 600 && Number.parseInt(android.ttl) > 0);
    assert.deepEqual(message, { token, data: {
      type: 'INBOX_CHANGED', ...receipt, expiresAt: String(Math.floor(expiry.getTime() / 1000)), destination: 'NEARBY_SOS'
    } });
    return Response.json({ name: 'projects/disaster-management-app1/messages/fixture' });
  });
  assert.deepEqual(await send(token, expiry, { ...receipt, packageName: 'com.disastermanagement.mobile_app', nearby: true }), { state: 'PROVIDER_ACCEPTED',
    providerMessageId: 'projects/disaster-management-app1/messages/fixture' });
});

test('FCM blocks a stalled token supplier before any provider request', async () => {
  let calls = 0;
  const send = createFcmSender('resq-staging', () => new Promise(() => {}), async () => {
    calls++;
    return Response.json({ name: 'projects/resq-staging/messages/fixture' });
  }, 500);
  assert.deepEqual(await send(token, future()), { state: 'RETRY_PENDING', retryAfterSeconds: 60 });
  assert.equal(calls, 0);
});


test('FCM never calls the provider for an expired notice and rejects a cross-project receipt', async () => {
  let calls = 0;
  const send = createFcmSender('resq-staging', auth, async () => {
    calls++;
    return Response.json({ name: 'projects/different-project/messages/fixture' });
  });
  assert.deepEqual(await send(token, new Date(0)), { state: 'EXPIRED' });
  assert.deepEqual(await send(token, new Date(NaN)), { state: 'EXPIRED' });
  assert.equal(calls, 0);
  assert.deepEqual(await send(token, future()), { state: 'UNCONFIRMED' });
  assert.equal(calls, 1);
});

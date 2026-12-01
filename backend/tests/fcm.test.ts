import test from 'node:test';
import assert from 'node:assert/strict';
import { createFcmSender } from '../src/integrations/push/fcm.js';

const token = 'synthetic-provider-binding-01';
const auth = async () => 'synthetic-access-token';

test('FCM adapter sends a generic wake-up and reports provider acceptance only', async () => {
  const send = createFcmSender('resq-staging', auth, async (url, init) => {
    assert.equal(url, 'https://fcm.googleapis.com/v1/projects/resq-staging/messages:send');
    assert.deepEqual(JSON.parse(String(init?.body)), { message: { token, data: { type: 'INBOX_CHANGED' } } });
    return Response.json({ name: 'projects/resq-staging/messages/fixture' });
  });
  assert.deepEqual(await send(token), { state: 'PROVIDER_ACCEPTED', providerMessageId: 'projects/resq-staging/messages/fixture' });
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
    assert.deepEqual(await createFcmSender('resq-staging', auth, async () => response)(token), expected);
  }
  const unavailable = createFcmSender('resq-staging', auth, async () => { throw new DOMException('Timeout', 'TimeoutError'); });
  assert.deepEqual(await unavailable(token), { state: 'UNCONFIRMED' });
  assert.deepEqual(await unavailable('bad'), { state: 'INVALID_DESTINATION' });
});

test('FCM blocks a stalled token supplier before any provider request', async () => {
  let calls = 0;
  const send = createFcmSender('resq-staging', () => new Promise(() => {}), async () => {
    calls++;
    return Response.json({ name: 'projects/resq-staging/messages/fixture' });
  }, 500);
  assert.deepEqual(await send(token), { state: 'RETRY_PENDING', retryAfterSeconds: 60 });
  assert.equal(calls, 0);
});

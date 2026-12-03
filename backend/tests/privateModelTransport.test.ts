import assert from 'node:assert/strict';
import test from 'node:test';
import { invokePrivateModel, PrivateModelTransportError } from '../src/integrations/privateModelTransport.js';

test('private model transport pins paths, limits outputs and rejects unauthorized or malformed exchanges', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const valid = { base: 'http://127.0.0.1:5555', key: 'a'.repeat(32), timeoutMs: 500 };
  const failure = (reason: string) => (error: unknown) =>
    error instanceof PrivateModelTransportError && error.reason === reason;

  globalThis.fetch = async (url, request) => {
    assert.equal(String(url), valid.base + '/v1/health');
    assert.equal(request?.method, 'GET');
    assert.equal(request?.redirect, 'error');
    assert.equal(new Headers(request?.headers).get('Authorization'), 'Bearer ' + valid.key);
    return Response.json({ version: 'fixture-1' });
  };
  assert.deepEqual(await invokePrivateModel('health', valid), { version: 'fixture-1' });
  await assert.rejects(invokePrivateModel('health', { ...valid, base: 'http://public.example.invalid' }), failure('UNAVAILABLE'));
  await assert.rejects(invokePrivateModel('health', { ...valid, key: 'short' }), failure('UNAVAILABLE'));
  await assert.rejects(invokePrivateModel('health', valid, { forbidden: true }), failure('REJECTED'));
  await assert.rejects(invokePrivateModel('priority', valid, 'a'.repeat(3000)), failure('REJECTED'));
  globalThis.fetch = async () => new Response('not JSON', { status: 200 });
  await assert.rejects(invokePrivateModel('health', valid), failure('INVALID_OUTPUT'));
  globalThis.fetch = async () => new Response('a'.repeat(9000), { status: 200 });
  await assert.rejects(invokePrivateModel('health', valid), failure('INVALID_OUTPUT'));
  globalThis.fetch = async () => new Response('sensitive provider reason', { status: 503 });
  await assert.rejects(invokePrivateModel('health', valid), failure('UNAVAILABLE'));
});

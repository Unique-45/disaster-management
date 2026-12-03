import assert from 'node:assert/strict';
import test from 'node:test';
import { httpsVerificationTransport } from '../src/integrations/email/httpsVerificationTransport.js';

test('account mail requires HTTPS configuration and an explicit relay acceptance', async () => {
  const token = 'a'.repeat(32);
  const env = { RESQ_ACCOUNT_MAIL_URL: 'https://mail.fixture.invalid/transactional', RESQ_ACCOUNT_MAIL_TOKEN: token };
  assert.equal(httpsVerificationTransport({ ...env, RESQ_ACCOUNT_MAIL_URL: 'http://mail.fixture.invalid' }), undefined);
  assert.equal(httpsVerificationTransport({ ...env, RESQ_LOCAL_DEMO: 'true' }), undefined);
  let status = 202;
  const sent: string[] = [];
  const transport = httpsVerificationTransport(env, async (url, init) => {
    assert.equal(String(url), env.RESQ_ACCOUNT_MAIL_URL);
    assert.equal(init?.redirect, 'error');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer ' + token);
    sent.push(JSON.parse(String(init?.body)).template);
    return new Response(null, { status });
  })!;
  const message = { to: 'citizen@fixture.invalid', token: 'fixture', expiresAt: new Date(), correlationId: 'fixture' };
  await transport.sendVerificationEmail(message);
  status = 503;
  await assert.rejects(transport.sendPasswordResetEmail!(message), /did not accept/);
  assert.deepEqual(sent, ['VERIFY_EMAIL', 'PASSWORD_RESET']);
});

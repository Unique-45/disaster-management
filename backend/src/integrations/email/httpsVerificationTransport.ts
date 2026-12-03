import type { VerificationEmailMessage, VerificationEmailTransport } from './verificationEmailTransport.js';

export function httpsVerificationTransport(env: NodeJS.ProcessEnv = process.env,
  send: typeof fetch = fetch): VerificationEmailTransport | undefined {
  if (env.RESQ_LOCAL_DEMO === 'true') return;
  const url = env.RESQ_ACCOUNT_MAIL_URL;
  const token = env.RESQ_ACCOUNT_MAIL_TOKEN;
  if (!url || !URL.canParse(url) || !token || !/^[A-Za-z0-9._~+/=-]{32,1024}$/.test(token)) return;
  const endpoint = new URL(url);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) return;

  async function deliver(message: VerificationEmailMessage, template: 'VERIFY_EMAIL' | 'PASSWORD_RESET') {
    const response = await send(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ template, to: message.to, token: message.token,
        expiresAt: message.expiresAt.toISOString(), correlationId: message.correlationId })
    });
    await response.body?.cancel();
    if (response.status !== 202) throw new Error('The account mail relay did not accept the message.');
  }
  return {
    sendVerificationEmail: message => deliver(message, 'VERIFY_EMAIL'),
    sendPasswordResetEmail: message => deliver(message, 'PASSWORD_RESET')
  };
}

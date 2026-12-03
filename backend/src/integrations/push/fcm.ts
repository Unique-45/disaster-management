import { z } from 'zod';

const accepted = z.object({ name: z.string().max(255).regex(/^projects\/[^/]+\/messages\/.+$/) });
const rejection = z.object({ error: z.object({
  details: z.array(z.object({ '@type': z.string(), errorCode: z.string().optional() })).optional()
}) });

export type PushResult =
  | { state: 'PROVIDER_ACCEPTED'; providerMessageId: string }
  | { state: 'INVALID_DESTINATION' | 'REJECTED' | 'UNCONFIRMED' | 'EXPIRED' }
  | { state: 'RETRY_PENDING'; retryAfterSeconds: number };

export function createFcmSender(
  projectId: string, getAccessToken: (signal: AbortSignal) => Promise<string>, transport = fetch, timeoutMs = 5000
) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) ||
      !Number.isInteger(timeoutMs) || timeoutMs < 500 || timeoutMs > 10000) {
    throw new Error('FCM project ID or timeout is invalid.');
  }
  const endpoint = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

  return async function sendInboxWakeup(token: string, expiresAt: Date,
    androidReceipt?: { bindingId: string; noticeId: string; attemptId: string; packageName: string; nearby?: boolean }): Promise<PushResult> {
    const expiry = Math.floor(expiresAt.getTime() / 1000);
    if (!Number.isFinite(expiry) || expiry * 1000 <= Date.now()) return { state: 'EXPIRED' };
    if (!/^[A-Za-z0-9_:-]{20,4096}$/.test(token)) return { state: 'INVALID_DESTINATION' };
    const controller = new AbortController();
    const signal = controller.signal;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let sending = false;
    try {
      const deadline = new Promise<never>((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      const bearer = await Promise.race([getAccessToken(signal), deadline]);
      if (!bearer.trim()) return { state: 'REJECTED' };
      signal.throwIfAborted();
      const remaining = Math.floor((expiry * 1000 - Date.now()) / 1000);
      if (remaining < 1) return { state: 'EXPIRED' };
      sending = true;
      const response = await Promise.race([transport(endpoint, {
        method: 'POST', redirect: 'error', signal,
        headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: {
          token,
          data: { type: 'INBOX_CHANGED', ...(androidReceipt && { bindingId: androidReceipt.bindingId,
            noticeId: androidReceipt.noticeId, attemptId: androidReceipt.attemptId, expiresAt: String(expiry),
            ...(androidReceipt.nearby && { destination: 'NEARBY_SOS' }) }) },
          android: { priority: androidReceipt ? 'high' : 'normal', ttl: `${Math.min(remaining, 86400)}s`,
            ...(androidReceipt && { restricted_package_name: androidReceipt.packageName }) },
          ...(!androidReceipt && { apns: {
            headers: {
              'apns-priority': '5',
              'apns-push-type': 'background',
              'apns-expiration': String(expiry),
            },
            payload: { aps: { 'content-available': 1 } },
          } }),
        } })
      }), deadline]);
      if (response.status === 429 || response.status === 503) {
        const header = response.headers.get('retry-after')?.trim() ?? '';
        const delay = /^\d+$/.test(header) ? Number(header) : (Date.parse(header) - Date.now()) / 1000;
        return { state: 'RETRY_PENDING', retryAfterSeconds: Number.isFinite(delay) ? Math.max(60, Math.ceil(delay)) : 60 };
      }
      if (response.status >= 500) return { state: 'UNCONFIRMED' };
      if (!response.ok) {
        const result = rejection.safeParse(await Promise.race([response.json(), deadline]).catch(() => null));
        const unregistered = result.success && result.data.error.details?.some(detail =>
          detail['@type'] === 'type.googleapis.com/google.firebase.fcm.v1.FcmError' && detail.errorCode === 'UNREGISTERED'
        );
        return { state: unregistered ? 'INVALID_DESTINATION' : 'REJECTED' };
      }
      const result = accepted.safeParse(await Promise.race([response.json(), deadline]).catch(() => null));
      return result.success && result.data.name.startsWith(`projects/${projectId}/messages/`)
        ? { state: 'PROVIDER_ACCEPTED', providerMessageId: result.data.name }
        : { state: 'UNCONFIRMED' };
    } catch {
      // Acceptance may have preceded the lost response. The caller must not infer delivery or retry blindly.
      return sending ? { state: 'UNCONFIRMED' } : { state: 'RETRY_PENDING', retryAfterSeconds: 60 };
    } finally {
      clearTimeout(timeout);
    }
  };
}

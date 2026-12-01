import { z } from 'zod';

const accepted = z.object({ name: z.string().regex(/^projects\/[^/]+\/messages\/.+$/) });
const rejection = z.object({ error: z.object({
  details: z.array(z.object({ '@type': z.string(), errorCode: z.string().optional() })).optional()
}) });

export type PushResult =
  | { state: 'PROVIDER_ACCEPTED'; providerMessageId: string }
  | { state: 'INVALID_DESTINATION' | 'REJECTED' | 'UNCONFIRMED' }
  | { state: 'RETRY_PENDING'; retryAfterSeconds: number };

export function createFcmSender(
  projectId: string, getAccessToken: (signal: AbortSignal) => Promise<string>, transport = fetch, timeoutMs = 5000
) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) ||
      !Number.isInteger(timeoutMs) || timeoutMs < 500 || timeoutMs > 10000) {
    throw new Error('FCM project ID or timeout is invalid.');
  }
  const endpoint = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

  return async function sendInboxWakeup(token: string): Promise<PushResult> {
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
      sending = true;
      const response = await Promise.race([transport(endpoint, {
        method: 'POST', redirect: 'error', signal,
        headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { token, data: { type: 'INBOX_CHANGED' } } })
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
      return result.success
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

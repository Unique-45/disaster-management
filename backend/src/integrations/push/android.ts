import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { GoogleAuth } from 'google-auth-library';
import { createFcmSender } from './fcm.js';

const projectId = 'disaster-management-app1';
const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/firebase.messaging'] });
const sender = createFcmSender(projectId, async () => await auth.getAccessToken() ?? '');

function tokenKey(): Buffer {
  return Buffer.from(process.env.ANDROID_FCM_TOKEN_KEY ?? '', 'hex');
}

export function androidPushEnabled(): boolean {
  return process.env.ANDROID_FCM_ENABLED === 'true' &&
    /^[0-9a-f]{64}$/i.test(process.env.ANDROID_FCM_TOKEN_KEY ?? '');
}

export function protectAndroidToken(token: string, tokenHash: string): Uint8Array<ArrayBuffer> {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), nonce);
  cipher.setAAD(Buffer.from(tokenHash));
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return new Uint8Array(Buffer.concat([nonce, cipher.getAuthTag(), encrypted]));
}

export function sendAndroidPush(input: {
  encrypted: Uint8Array; tokenHash: string; bindingId: string; noticeId: string; attemptId: string; expiresAt: Date; nearby: boolean;
}) {
  const value = Buffer.from(input.encrypted);
  const decipher = createDecipheriv('aes-256-gcm', tokenKey(), value.subarray(0, 12));
  decipher.setAAD(Buffer.from(input.tokenHash));
  decipher.setAuthTag(value.subarray(12, 28));
  const token = Buffer.concat([decipher.update(value.subarray(28)), decipher.final()]).toString('utf8');
  return sender(token, input.expiresAt, {
    bindingId: input.bindingId, noticeId: input.noticeId, attemptId: input.attemptId,
    packageName: 'com.disastermanagement.mobile_app', nearby: input.nearby
  });
}

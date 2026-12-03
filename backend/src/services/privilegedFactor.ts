import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { ServiceUnavailableError } from '../utils/errors.js';

export const privilegedMfaRequired = () =>
  process.env.NODE_ENV === 'production' || process.env.STAFF_MFA_ENFORCED === 'true';

export function privilegedKey() {
  const value = process.env.STAFF_MFA_KEY ?? '';
  if (!/^[0-9a-f]{64}$/i.test(value) || value.toLowerCase() === process.env.JWT_SECRET?.toLowerCase()) {
    throw new ServiceUnavailableError('Privileged sign-in is unavailable.');
  }
  return Buffer.from(value, 'hex');
}

export const base32Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function decodeFactor(encoded: string) {
  const bytes = [];
  let bits = 0;
  let value = 0;
  for (const character of encoded) {
    value = (value << 5) | base32Alphabet.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function codeAt(secret: Uint8Array, step: bigint) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(step);
  const hash = createHmac('sha1', secret).update(counter).digest();
  const offset = hash[hash.length - 1] & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export function matchingStep(secret: Uint8Array, code: string, now: Date, lastStep: bigint | null) {
  const recent = BigInt(Math.floor(now.getTime() / 30_000));
  for (const step of [recent, recent - 1n, recent + 1n]) {
    if (step >= 0 && (lastStep === null || step > lastStep) &&
        timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(code))) return step;
  }
  return null;
}

export function sealFactor(userId: string, factor: Buffer) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', privilegedKey(), nonce);
  cipher.setAAD(Buffer.from('resq-staff-factor/' + userId));
  const ciphertext = Buffer.concat([cipher.update(factor), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]);
}

export function openFactor(userId: string, envelope: Uint8Array) {
  const bytes = Buffer.from(envelope);
  const cipher = createDecipheriv('aes-256-gcm', privilegedKey(), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from('resq-staff-factor/' + userId));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]);
}

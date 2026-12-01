import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';

// RFC 9106 §4's 64 MiB profile for memory-constrained environments.
const profile = {
  type: argon2.argon2id,
  version: 0x13,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 4,
  hashLength: 32
} as const;
const saltLength = 16;
const maxPasswordBytes = 1_024;

const hashPrefix = `$argon2id$v=${profile.version}$m=${profile.memoryCost},t=${profile.timeCost},p=${profile.parallelism}$`;
// Canonical unpadded base64 for a 16-byte salt and a 32-byte digest.
const saltAndDigest = /^[A-Za-z0-9+/]{21}[AQgw]\$[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]$/;
const encodedPayloadLength = 22 + 1 + 43;

function isValidPassword(password: unknown): password is string {
  return typeof password === 'string'
    && password.length > 0
    && password.length <= maxPasswordBytes
    && !/[\uD800-\uDFFF]/u.test(password)
    && Buffer.byteLength(password, 'utf8') <= maxPasswordBytes;
}

export async function hashPassword(password: unknown): Promise<string> {
  if (!isValidPassword(password)) {
    throw new TypeError('Invalid password input');
  }

  try {
    return await argon2.hash(password, { ...profile, salt: randomBytes(saltLength) });
  } catch {
    throw new Error('Password hashing failed');
  }
}

export async function verifyPassword(password: unknown, storedHash: unknown): Promise<boolean> {
  // Stored parameters control the verifier's resource use. Allow only this foundation's profile.
  if (!isValidPassword(password)
    || typeof storedHash !== 'string'
    || storedHash.length !== hashPrefix.length + encodedPayloadLength
    || !storedHash.startsWith(hashPrefix)
    || !saltAndDigest.test(storedHash.slice(hashPrefix.length))) {
    return false;
  }

  try {
    return await argon2.verify(storedHash, password);
  } catch {
    return false;
  }
}

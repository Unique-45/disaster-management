import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ServiceUnavailableError } from '../utils/errors.js';

type Custody = 'exercise' | 'ground' | 'incident' | 'community' | 'case';

function key(custody: Custody) {
  const exercise = process.env.RESQ_LOCAL_DEMO === 'true' && process.env.NODE_ENV !== 'production';
  const value = custody === 'case' ? process.env.RESQ_CASE_EVIDENCE_KEY
    : custody === 'incident' && !exercise ? process.env.RESQ_INCIDENT_EVIDENCE_KEY
    : custody === 'ground' && !exercise ? process.env.RESQ_GROUND_EVIDENCE_KEY
    : custody === 'community' && !exercise ? process.env.RESQ_COMMUNITY_EVIDENCE_KEY
    : process.env.RESQ_EXERCISE_DOCUMENT_KEY;
  if (!value || !/^[0-9a-f]{64}$/i.test(value)) throw new ServiceUnavailableError('Evidence custody key unavailable.');
  return Buffer.from(value, 'hex');
}

export function sealEvidence(content: string, context: string, custody: Custody = 'exercise') {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(custody), iv);
  cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([cipher.update(content, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

export function openEvidence(envelope: Uint8Array, context: string, custody: Custody = 'exercise') {
  const bytes = Buffer.from(envelope);
  const secret = key(custody);
  try {
    const reader = createDecipheriv('aes-256-gcm', secret, bytes.subarray(0, 12));
    reader.setAuthTag(bytes.subarray(12, 28));
    reader.setAAD(Buffer.from(context));
    return Buffer.concat([reader.update(bytes.subarray(28)), reader.final()]).toString('utf8');
  } catch {
    throw new ServiceUnavailableError('Document integrity could not be verified.');
  }
}

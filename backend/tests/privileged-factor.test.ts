import assert from 'node:assert/strict';
import test from 'node:test';
import { codeAt, decodeFactor, matchingStep } from '../src/services/privilegedFactor.js';

test('TOTP SHA-1 RFC 6238 vector and replay boundary', () => {
  const key = decodeFactor('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(key.toString(), '12345678901234567890');
  assert.equal(codeAt(key, 1n), '287082');
  assert.equal(matchingStep(key, '287082', new Date(59_000), null), 1n);
  assert.equal(matchingStep(key, '287082', new Date(59_000), 1n), null);
  assert.equal(matchingStep(key, '287082', new Date(120_000), null), null);
});

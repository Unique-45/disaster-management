import { describe, it, expect } from 'vitest';
import { calculateFreshness } from '../lib/freshness';

describe('Freshness Calculation Utility', () => {
  it('returns CURRENT for timestamps within the last 60 minutes', () => {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    expect(calculateFreshness(thirtyMinutesAgo)).toBe('CURRENT');

    const justNow = new Date().toISOString();
    expect(calculateFreshness(justNow)).toBe('CURRENT');
  });

  it('returns STALE for timestamps between 1 and 24 hours old', () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    expect(calculateFreshness(twoHoursAgo)).toBe('STALE');

    const tenHoursAgo = new Date(Date.now() - 10 * 60 * 60 * 1000).toISOString();
    expect(calculateFreshness(tenHoursAgo)).toBe('STALE');
  });

  it('returns EXPIRED for timestamps older than 24 hours', () => {
    const twentyFiveHoursAgo = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    expect(calculateFreshness(twentyFiveHoursAgo)).toBe('EXPIRED');

    const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    expect(calculateFreshness(twoDaysAgo)).toBe('EXPIRED');
  });

  it('returns UNKNOWN for undefined, null, or invalid date strings', () => {
    expect(calculateFreshness(undefined)).toBe('UNKNOWN');
    expect(calculateFreshness(null as unknown as string)).toBe('UNKNOWN');
    expect(calculateFreshness('invalid-timestamp-string')).toBe('UNKNOWN');
  });
});

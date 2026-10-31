import { FreshnessState } from '../types';

/**
 * Evaluates data freshness according to docs/STATUS_LIFECYCLE.md §8.
 * - CURRENT: < 60 minutes old
 * - STALE: 1 - 24 hours old
 * - EXPIRED: > 24 hours old or past explicit expiration
 */
export function calculateIncidentFreshness(
  timestampStr?: string | null
): FreshnessState {
  if (!timestampStr) return 'UNKNOWN';

  try {
    const timestamp = new Date(timestampStr).getTime();
    if (isNaN(timestamp)) return 'UNKNOWN';

    const now = Date.now();
    const ageMs = now - timestamp;

    if (ageMs < 0) return 'CURRENT'; // future timestamp or slight clock skew
    if (ageMs < 60 * 60 * 1000) return 'CURRENT';
    if (ageMs < 24 * 60 * 60 * 1000) return 'STALE';
    return 'EXPIRED';
  } catch {
    return 'UNKNOWN';
  }
}

export function calculateAlertFreshness(
  issuedAtStr?: string,
  expiresAtStr?: string
): FreshnessState {
  if (!expiresAtStr && !issuedAtStr) return 'UNKNOWN';

  try {
    const now = Date.now();
    if (expiresAtStr) {
      const expiresAt = new Date(expiresAtStr).getTime();
      if (!isNaN(expiresAt) && now > expiresAt) {
        return 'EXPIRED';
      }
    }

    if (issuedAtStr) {
      const issuedAt = new Date(issuedAtStr).getTime();
      if (!isNaN(issuedAt)) {
        const ageMs = now - issuedAt;
        if (ageMs > 6 * 60 * 60 * 1000) return 'STALE';
      }
    }

    return 'CURRENT';
  } catch {
    return 'UNKNOWN';
  }
}

// Canonical alias
export const calculateFreshness = calculateIncidentFreshness;

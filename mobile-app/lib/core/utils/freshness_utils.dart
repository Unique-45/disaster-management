import '../../models/sync_state.dart';

class FreshnessUtils {
  FreshnessUtils._();

  /// Calculates FreshnessState based on timestamp and thresholds
  /// Current: < 30 minutes
  /// Cached: 30 minutes to 2 hours
  /// Stale: > 2 hours
  /// Expired: past validUntil date
  static FreshnessState calculateFreshness({
    required DateTime? timestamp,
    DateTime? validUntil,
    Duration staleThreshold = const Duration(hours: 2),
    Duration cachedThreshold = const Duration(minutes: 30),
  }) {
    if (timestamp == null) return FreshnessState.unknown;

    final now = DateTime.now();

    if (validUntil != null && now.isAfter(validUntil)) {
      return FreshnessState.expired;
    }

    final age = now.difference(timestamp);
    if (age > staleThreshold) {
      return FreshnessState.stale;
    } else if (age > cachedThreshold) {
      return FreshnessState.cached;
    } else {
      return FreshnessState.current;
    }
  }
}

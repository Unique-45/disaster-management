import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/core/utils/freshness_utils.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/models/sync_state.dart';

void main() {
  group('LocationSnapshot Tests', () {
    test('Correctly distinguishes current vs last-known location', () {
      final currentLoc = LocationSnapshot(
        latitude: 28.6139,
        longitude: 77.2090,
        capturedAt: DateTime.now(),
        source: LocationSource.gps,
        isCurrent: true,
      );

      final lastKnownLoc = LocationSnapshot(
        latitude: 28.6139,
        longitude: 77.2090,
        capturedAt: DateTime.now().subtract(const Duration(hours: 3)),
        source: LocationSource.lastKnown,
        isCurrent: false,
      );

      expect(currentLoc.isCurrent, isTrue);
      expect(lastKnownLoc.isCurrent, isFalse);
      expect(lastKnownLoc.source, LocationSource.lastKnown);
    });

    test('FreshnessUtils evaluates current, cached, stale, and expired', () {
      final now = DateTime.now();

      final current = FreshnessUtils.calculateFreshness(
        timestamp: now.subtract(const Duration(minutes: 5)),
      );
      expect(current, FreshnessState.current);

      final cached = FreshnessUtils.calculateFreshness(
        timestamp: now.subtract(const Duration(minutes: 45)),
      );
      expect(cached, FreshnessState.cached);

      final stale = FreshnessUtils.calculateFreshness(
        timestamp: now.subtract(const Duration(hours: 3)),
      );
      expect(stale, FreshnessState.stale);

      final expired = FreshnessUtils.calculateFreshness(
        timestamp: now.subtract(const Duration(hours: 1)),
        validUntil: now.subtract(const Duration(minutes: 10)),
      );
      expect(expired, FreshnessState.expired);
    });
  });
}

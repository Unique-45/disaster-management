import '../data/repositories/alert_repository.dart';
import '../models/app_alert.dart';
import '../models/emergency.dart';
import '../models/sync_state.dart';

class MockAlertRepository implements AlertRepository {
  final List<AppAlert> _alerts = [];

  MockAlertRepository() {
    _populateAlerts();
  }

  void _populateAlerts() {
    final now = DateTime.now();

    // 1. Official Weather Alert (IMD) - Critical
    _alerts.add(
      AppAlert(
        alertId: 'alt_official_01',
        title: 'Red Warning: Severe Rain & Flash Flood Risk',
        message:
            'Extremely heavy precipitation expected over low-lying river areas during the next 6 hours. Evacuate basement areas.',
        severity: Severity.critical,
        sourceType: AlertSourceType.officialMeteorological,
        sourceName: 'India Meteorological Department (IMD)',
        area: 'North & East Riverbank Sector',
        issuedAt: now.subtract(const Duration(minutes: 45)),
        validUntil: now.add(const Duration(hours: 5)),
        receivedAt: now.subtract(const Duration(minutes: 40)),
        freshness: FreshnessState.current,
      ),
    );

    // 2. Nearby Device Bluetooth Alert - High (Unverified peer report)
    _alerts.add(
      AppAlert(
        alertId: 'alt_peer_02',
        title: 'Nearby Alert: Submerged Underpass',
        message:
            'Underpass water level exceeding 4 feet. Multiple vehicles stalled. Avoid this route.',
        severity: Severity.high,
        sourceType: AlertSourceType.peerBluetooth,
        sourceName: 'Nearby Device Relay (Hop: 1)',
        area: 'Central Metro Underpass',
        issuedAt: now.subtract(const Duration(hours: 1, minutes: 10)),
        validUntil: now.add(const Duration(hours: 2)),
        receivedAt: now.subtract(const Duration(minutes: 15)),
        freshness: FreshnessState.cached,
      ),
    );

    // 3. Stale / Expired Warning for demonstration of §5.8 & §12
    _alerts.add(
      AppAlert(
        alertId: 'alt_expired_03',
        title: 'High Wind Advisory (Expired)',
        message:
            'Gusty winds up to 45 km/h predicted. Validity period has elapsed.',
        severity: Severity.moderate,
        sourceType: AlertSourceType.officialMeteorological,
        sourceName: 'State Disaster Management Authority',
        area: 'District South',
        issuedAt: now.subtract(const Duration(hours: 12)),
        validUntil: now.subtract(const Duration(hours: 2)),
        receivedAt: now.subtract(const Duration(hours: 12)),
        freshness: FreshnessState.expired,
      ),
    );
  }

  @override
  Future<List<AppAlert>> getAlerts() async {
    await Future.delayed(const Duration(milliseconds: 150));
    return List.unmodifiable(_alerts);
  }
}

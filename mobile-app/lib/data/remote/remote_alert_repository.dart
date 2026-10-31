import '../../core/constants/api_paths.dart';
import '../../models/app_alert.dart';
import '../../models/emergency.dart';
import '../../models/sync_state.dart';
import '../repositories/alert_repository.dart';
import 'api_client.dart';

class RemoteAlertRepository implements AlertRepository {
  final ApiClient _apiClient;
  final List<AppAlert> _cachedAlerts = [];

  RemoteAlertRepository({required ApiClient apiClient})
      : _apiClient = apiClient;

  @override
  Future<List<AppAlert>> getAlerts() async {
    try {
      final response = await _apiClient.get(ApiPaths.weatherAlerts);
      final data = response['data'] as Map<String, dynamic>?;
      final items = (data?['items'] as List<dynamic>?) ?? [];

      _cachedAlerts.clear();
      for (final raw in items) {
        if (raw is Map<String, dynamic>) {
          final id = (raw['id'] ?? raw['sourceAlertId'] ?? '').toString();
          final alertType = raw['alertType']?.toString() ?? 'Weather';
          final severityStr = raw['severity']?.toString();
          final coverage = raw['coverage']?.toString();
          final source = raw['source']?.toString() ?? 'Official Meteorological Department';
          final issued = DateTime.tryParse(raw['issuedAt']?.toString() ?? '');
          final expires = DateTime.tryParse(raw['expiresAt']?.toString() ?? '');
          final status = raw['status']?.toString();

          final alert = AppAlert(
            alertId: id,
            title: '$alertType Alert ($status)',
            message: '$severityStr warning for $coverage issued by $source.',
            severity: Severity.fromString(severityStr == 'MEDIUM' ? 'MODERATE' : severityStr),
            sourceType: AlertSourceType.officialMeteorological,
            sourceName: source,
            area: coverage,
            issuedAt: issued,
            validUntil: expires,
            receivedAt: DateTime.now(),
            freshness: status == 'ACTIVE' ? FreshnessState.current : FreshnessState.cached,
          );
          _cachedAlerts.add(alert);
        }
      }

      return List.unmodifiable(_cachedAlerts);
    } catch (_) {
      // Return cached alerts on network failure or fallback if empty
      return List.unmodifiable(_cachedAlerts);
    }
  }
}

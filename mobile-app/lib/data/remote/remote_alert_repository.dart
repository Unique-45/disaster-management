import '../../core/constants/api_paths.dart';
import '../../models/app_alert.dart';
import '../../models/emergency.dart';
import '../../models/sync_state.dart';
import '../repositories/alert_repository.dart';
import 'api_client.dart';

class RemoteAlertRepository implements AlertRepository {
  final ApiClient _apiClient;

  RemoteAlertRepository({required ApiClient apiClient})
    : _apiClient = apiClient;

  @override
  Future<List<AppAlert>> getAlerts() async {
    final response = await _apiClient.get(ApiPaths.weatherAlerts);
    final data = response['data'];
    if (response['success'] != true ||
        data is! Map<String, dynamic> ||
        data['items'] is! List ||
        data['total'] != (data['items'] as List).length) {
      throw const FormatException('Invalid alert feed');
    }
    final cached = data['feedState'] == 'CACHED';
    final sourceKind = data['sourceKind'] == 'DEMO'
        ? AlertSourceType.demo
        : AlertSourceType.unverifiedExternal;

    return List.unmodifiable(
      (data['items'] as List).map((raw) {
        if (raw is! Map<String, dynamic> ||
            raw['id'] is! String ||
            (raw['id'] as String).isEmpty ||
            raw['alertType'] is! String ||
            raw['source'] is! String ||
            raw['severity'] is! String ||
            !const {
              'ACTIVE',
              'UPCOMING',
              'STALE',
              'UNKNOWN',
              'EXPIRED',
            }.contains(raw['status'])) {
          throw const FormatException('Invalid alert record');
        }
        final status = raw['status'] as String;
        final issued = _timestamp(raw['issuedAt']);
        final starts = _timestamp(raw['validFrom']);
        final expires = _timestamp(raw['expiresAt']);
        final retrieved = _timestamp(raw['retrievedAt']);
        final coverage = raw['coverage'] as String?;
        final severity = raw['severity'] as String;
        return AppAlert(
          alertId: raw['id'] as String,
          title: '${raw['alertType']} Alert ($status)',
          message: [
            '$severity warning',
            if (coverage != null) 'for $coverage',
          ].join(' '),
          severity: Severity.fromString(
            severity == 'MEDIUM' ? 'MODERATE' : severity,
          ),
          sourceType: sourceKind,
          sourceName: sourceKind == AlertSourceType.demo
              ? 'Simulated feed'
              : raw['source'] as String,
          area: coverage,
          issuedAt: issued?.millisecondsSinceEpoch == 0 ? null : issued,
          validFrom: starts,
          validUntil: expires,
          receivedAt:
              retrieved ?? issued ?? DateTime.fromMillisecondsSinceEpoch(0),
          cachedFeed: cached,
          freshness: switch (status) {
            'ACTIVE' when cached => FreshnessState.cached,
            'ACTIVE' when retrieved != null => FreshnessState.current,
            'STALE' => FreshnessState.stale,
            'EXPIRED' => FreshnessState.expired,
            _ => FreshnessState.unknown,
          },
        );
      }),
    );
  }

  DateTime? _timestamp(Object? value) {
    if (value == null) return null;
    if (value is String) {
      final parsed = DateTime.tryParse(value);
      if (parsed != null) return parsed;
    }
    throw const FormatException('Invalid alert timestamp');
  }
}

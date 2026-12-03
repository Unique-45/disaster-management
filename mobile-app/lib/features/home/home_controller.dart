import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
import '../../data/repositories/alert_repository.dart';
import '../../data/remote/api_client.dart';
import '../../data/remote/remote_emergency_repository.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../models/app_alert.dart';
import '../alerts/alert_failure.dart';
import '../../models/emergency.dart';
import '../../models/location_snapshot.dart';
import '../../models/sync_state.dart';
import '../../services/location_service.dart';

typedef SosAreaWarning = ({
  String title,
  String source,
  DateTime expires,
  EmergencyType type,
  Severity severity,
});

class QuickSosPreparation {
  QuickSosPreparation(this.armedAt);

  final DateTime armedAt;
  LocationSnapshot? location;
  SosAreaWarning? warning;
  String? weather;
}

class HomeController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  final AlertRepository _alertRepo;
  final bool loadLegacyAlerts;
  final LocationService? _locationService;
  final ApiClient? _apiClient;
  final _uuid = const Uuid();
  final Duration Function() Function()? _sosClock;

  ConnectivityStatus _connectivity = ConnectivityStatus.online;
  List<EmergencyReport> _recentIncidents = [];
  List<AppAlert> _activeAlerts = [];
  String? alertError;
  bool _isLoading = false;
  String? _errorMessage;
  StreamSubscription<int>? _syncSub;
  StreamSubscription<bool>? _reachabilitySub;
  bool get isSimulationOffline => !_emergencyRepo.isOnline;
  bool _disposed = false;
  int _pendingSyncCount = 0;

  bool _isSubmittingQuickSos = false;
  String? _quickSosMessage;
  EmergencyReport? _lastQuickSosReport;

  HomeController({
    required EmergencyRepository emergencyRepository,
    required AlertRepository alertRepository,
    this.loadLegacyAlerts = true,
    LocationService? locationService,
    ApiClient? apiClient,
    Duration Function() Function()? sosClock,
  }) : _emergencyRepo = emergencyRepository,
       _alertRepo = alertRepository,
       _locationService = locationService,
       _apiClient = apiClient,
       _sosClock = sosClock {
    _connectivity = _emergencyRepo.isOnline
        ? ConnectivityStatus.online
        : ConnectivityStatus.offline;
    _init();
  }

  ConnectivityStatus get connectivity => _connectivity;
  List<EmergencyReport> get recentIncidents => _recentIncidents;
  List<AppAlert> get activeAlerts => _activeAlerts;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;
  int get pendingSyncCount => _pendingSyncCount;
  bool get isSubmittingQuickSos => _isSubmittingQuickSos;
  String? get quickSosMessage => _quickSosMessage;
  EmergencyReport? get lastQuickSosReport => _lastQuickSosReport;

  void _init() {
    _pendingSyncCount = _emergencyRepo.currentPendingSyncCount;
    _syncSub = _emergencyRepo.pendingSyncCountStream.listen((count) {
      _pendingSyncCount = count;
      notifyListeners();
    });
    if (_emergencyRepo case final RemoteEmergencyRepository remote) {
      _reachabilitySub = remote.backendReachability.distinct().listen((
        reachable,
      ) {
        if (isSimulationOffline) return;
        _connectivity = reachable
            ? ConnectivityStatus.online
            : ConnectivityStatus.uncertain;
        notifyListeners();
      });
    }
    loadDashboard();
  }

  Future<void> setConnectivity(ConnectivityStatus status) async {
    final wasOffline = !_emergencyRepo.isOnline;
    _connectivity = status;
    final isOnline = status == ConnectivityStatus.online;
    _emergencyRepo.setOnline(isOnline);
    notifyListeners();

    if (wasOffline && isOnline) {
      // Reconnected: trigger automatic synchronization of pending offline reports
      await syncPendingReports();
    }
  }

  Future<void> loadDashboard() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final incidents = await _emergencyRepo.getNearbyIncidents();

      _recentIncidents = incidents.take(3).toList();
    } catch (e) {
      _errorMessage = 'Could not refresh dashboard data.';
    }
    try {
      if (!loadLegacyAlerts) return;
      final alerts = await _alertRepo.getAlerts();
      alertError = alerts.any((alert) => alert.cachedFeed)
          ? 'The alert source could not be refreshed. Open Alerts to see saved information.'
          : null;
      _activeAlerts = alerts
          .where((alert) => alert.evaluatedFreshness == FreshnessState.current)
          .take(2)
          .toList();
    } catch (error) {
      alertError = alertFailureMessage(error);
      _activeAlerts = [];
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> syncPendingReports() async {
    if (!_emergencyRepo.isOnline) {
      // Cannot sync while in offline mode
      return;
    }

    try {
      await _emergencyRepo.syncPendingReports();
      await loadDashboard();
    } catch (_) {
      _errorMessage = 'Synchronization incomplete. Will retry when connected.';
      notifyListeners();
    }
  }

  Duration Function() startSosElapsed() {
    final factory = _sosClock;
    if (factory != null) return factory();
    final clock = Stopwatch()..start();
    return () => clock.elapsed;
  }

  Future<LocationSnapshot?> _prepareQuickSosLocation() async {
    final service = _locationService;
    try {
      if (service == null ||
          await service.checkPermission() != LocationPermissionStatus.granted) {
        return null;
      }
      return await service.getCurrentLocation().timeout(
        const Duration(seconds: 3),
      );
    } catch (_) {
      return null;
    }
  }

  QuickSosPreparation prepareQuickSos(
    DateTime armedAt,
    bool Function() isArmed,
  ) {
    final result = QuickSosPreparation(armedAt);
    unawaited(_prepareSosContext(result, isArmed));
    return result;
  }

  Future<void> _prepareSosContext(
    QuickSosPreparation result,
    bool Function() isArmed,
  ) async {
    final fix = await _prepareQuickSosLocation();
    if (_disposed ||
        !isArmed() ||
        fix == null ||
        !fix.isCurrent ||
        fix.source != LocationSource.gps ||
        !fix.latitude.isFinite ||
        !fix.longitude.isFinite ||
        fix.latitude.abs() > 90 ||
        fix.longitude.abs() > 180 ||
        (fix.accuracyMeters != null &&
            (!fix.accuracyMeters!.isFinite || fix.accuracyMeters! < 0))) {
      return;
    }
    final age = DateTime.now().difference(fix.capturedAt);
    if (age.isNegative || age > const Duration(minutes: 5)) return;
    result.location = fix;
    final api = _apiClient;
    if (api == null || api.authToken == null || !_emergencyRepo.isOnline) {
      return;
    }
    final position = {'latitude': fix.latitude, 'longitude': fix.longitude};
    await Future.wait([
      _loadSosAreaWarning(api, position).then((warning) {
        if (isArmed() && !_disposed) result.warning = warning;
      }),
      _loadSosWeather(api, position).then((weather) {
        if (isArmed() && !_disposed) result.weather = weather;
      }),
    ]);
  }

  Future<SosAreaWarning?> _loadSosAreaWarning(
    ApiClient api,
    Map<String, double> position,
  ) async {
    try {
      final response = await api.post(
        '/api/v1/disaster-alerts/feed',
        body: position,
      );
      final data = response['data'];
      if (response['success'] != true || data is! Map || data['items'] is! List) {
        return null;
      }
      final now = DateTime.now();
      for (final item in (data['items'] as List).whereType<Map>()) {
        final expires = DateTime.tryParse(item['expiresAt']?.toString() ?? '');
        final issued = DateTime.tryParse(item['publishedAt']?.toString() ?? '');
        final title = item['title'];
        final source = item['source'];
        if (item['sourceKind'] == 'PLATFORM_AUTHORITY' &&
            item['status'] == 'PUBLISHED' &&
            expires != null &&
            expires.isAfter(now) &&
            issued != null &&
            !issued.isAfter(now) &&
            title is String &&
            title.isNotEmpty &&
            title.length <= 140 &&
            source is String &&
            source.isNotEmpty &&
            source.length <= 80) {
          return (
            title: title,
            source: source,
            expires: expires,
            type: EmergencyType.fromString(item['type']?.toString()),
            severity: Severity.fromString(item['severity']?.toString()),
          );
        }
      }
    } catch (_) {
      // Optional context is unavailable. Confirmation can still submit immediately.
    }
    return null;
  }

  Future<String?> _loadSosWeather(
    ApiClient api,
    Map<String, double> position,
  ) async {
    try {
      final response = await api.post(
        '/api/v1/weather/current',
        body: {
          for (final entry in position.entries)
            entry.key: double.parse(entry.value.toStringAsFixed(2)),
        },
      );
      final data = response['data'];
      if (response['success'] != true ||
          data is! Map ||
          data['state'] != 'CURRENT' ||
          data['source'] != 'Open-Meteo' ||
          data['current'] is! Map) {
        return null;
      }
      final sample = data['current'] as Map;
      final validAt = DateTime.tryParse(sample['validAt']?.toString() ?? '');
      final temperature = sample['temperatureC'];
      final wind = sample['windKmh'];
      if (validAt == null ||
          validAt.isAfter(DateTime.now().add(const Duration(minutes: 5)))) {
        return null;
      }
      final measurements = [
        if (temperature is num && temperature.isFinite)
          '${temperature.toStringAsFixed(1)} °C',
        if (wind is num && wind.isFinite)
          'wind ${wind.toStringAsFixed(0)} km/h',
      ];
      if (measurements.isEmpty) return null;
      return 'Open-Meteo near the prepared location at ${validAt.toUtc().toIso8601String()}: ${measurements.join(', ')}';
    } catch (_) {
      return null;
    }
  }

  /// Confirmation uses only context that has already arrived and never waits on providers.
  Future<EmergencyReport?> triggerQuickSos({
    QuickSosPreparation? prepared,
  }) async {
    if (_isSubmittingQuickSos) return null;
    _isSubmittingQuickSos = true;
    _quickSosMessage = null;
    notifyListeners();

    try {
      final location = prepared?.location;
      final candidate = prepared?.warning;
      final warning =
          candidate != null && candidate.expires.isAfter(DateTime.now())
          ? candidate
          : null;
      final weather = prepared?.weather;
      // 3. Construct description keeping facts, alerts, and inferences separate
      final descBuffer = StringBuffer(
        'QUICK SOS DISTRESS REPORT\n'
        'Citizen confirmed Quick SOS.',
      );

      if (location != null) {
        descBuffer.writeln(
          '\n• Location (${location.source.label}): '
          'Captured ${location.ageDescription}. Refer to protected report location fields.',
        );
      } else {
        descBuffer.writeln(
          '\n• Location: Coordinates unavailable at submission time.',
        );
      }

      if (warning != null) {
        descBuffer.writeln(
          '• Advisory area warning: ${warning.title} [${warning.source}]. '
          'Suggested category: ${warning.type.label}. Advisory severity: ${warning.severity.label}.',
        );
      }
      if (weather != null) descBuffer.writeln('• Advisory weather: $weather');

      final now = DateTime.now();
      final quickReport = EmergencyReport(
        clientReportId: _uuid.v4(),
        isQuickSos: true,
        type: warning?.type ?? EmergencyType.other,
        severity: Severity.unknown,
        description: descBuffer.toString().trim(),
        location: location,
        createdAt: prepared?.armedAt ?? now,
        updatedAt: now,
        syncState: SyncState.localOnly,
        verificationStatus: VerificationStatus.unverified,
        incidentStatus: IncidentStatus.reported,
      );

      final result = await _emergencyRepo.createReport(quickReport);
      _lastQuickSosReport = result;
      _pendingSyncCount = _emergencyRepo.currentPendingSyncCount;

      final repository = _emergencyRepo;
      _quickSosMessage = switch (result.syncState) {
        SyncState.serverAcknowledged when repository is RemoteEmergencyRepository && result.incidentId != null =>
          'Quick SOS received by server. Incident ID: ${result.incidentId}',
        SyncState.failedPermanently =>
          'The server rejected Quick SOS. Review it in My Reports.',
        SyncState.pending || SyncState.retryRequired || SyncState.localOnly
            when repository is RemoteEmergencyRepository &&
                repository.hasLocalQueue =>
          '${result.lastErrorCode == 'OFFLINE_QUEUED' ? 'Report was not delivered.' : 'Server delivery is unconfirmed.'} '
          'Saved on this device, pending retry.',
        _ => repository is RemoteEmergencyRepository
          ? 'Quick SOS server delivery is unconfirmed.'
          : 'Simulation only. No Quick SOS was sent to a server.',
      };

      unawaited(loadDashboard());
      return result;
    } catch (e) {
      _quickSosMessage = e is AppException
          ? e.message
          : 'Quick SOS submission could not be confirmed.';
      return null;
    } finally {
      _isSubmittingQuickSos = false;
      notifyListeners();
    }
  }

  @override
  void notifyListeners() {
    if (!_disposed) super.notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _syncSub?.cancel();
    _reachabilitySub?.cancel();
    super.dispose();
  }
}

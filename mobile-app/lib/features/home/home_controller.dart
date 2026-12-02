import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
import '../../data/repositories/alert_repository.dart';
import '../../data/remote/remote_emergency_repository.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../models/app_alert.dart';
import '../alerts/alert_failure.dart';
import '../../models/emergency.dart';
import '../../models/location_snapshot.dart';
import '../../models/sync_state.dart';
import '../../services/location_service.dart';

class HomeController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  final AlertRepository _alertRepo;
  final LocationService? _locationService;
  final _uuid = const Uuid();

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
    LocationService? locationService,
  }) : _emergencyRepo = emergencyRepository,
       _alertRepo = alertRepository,
       _locationService = locationService {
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

  Future<LocationSnapshot?> prepareQuickSosLocation() async {
    final service = _locationService;
    if (service == null) return null;
    try {
      var perm = await service.checkPermission();
      if (perm == LocationPermissionStatus.denied) {
        perm = await service.requestPermission();
      }
      if (perm != LocationPermissionStatus.granted) {
        return null;
      }
      final current = await service
          .getCurrentLocation(timeout: const Duration(seconds: 6))
          .timeout(const Duration(seconds: 7), onTimeout: () => null);
      if (current != null &&
          LocationService.isValidCoordinate(
            current.latitude,
            current.longitude,
          )) {
        return current;
      }
      final fallback = await service.getLastKnownLocation();
      if (fallback != null &&
          LocationService.isValidCoordinate(
            fallback.latitude,
            fallback.longitude,
          )) {
        return fallback;
      }
      return null;
    } catch (_) {
      try {
        final fallback = await service.getLastKnownLocation();
        if (fallback != null &&
            LocationService.isValidCoordinate(
              fallback.latitude,
              fallback.longitude,
            )) {
          return fallback;
        }
      } catch (_) {}
      return null;
    }
  }

  /// Submits Quick SOS after the confirmation action.
  /// Uses prepared location and attributable context without opening the form.
  /// Prevents concurrent/duplicate submissions.
  Future<EmergencyReport?> triggerQuickSos({
    LocationSnapshot? preparedLocation,
    DateTime? armedAt,
  }) async {
    if (_isSubmittingQuickSos) return null;
    _isSubmittingQuickSos = true;
    _quickSosMessage = null;
    notifyListeners();

    try {
      final location = preparedLocation;
      // 2. Identify contextual disaster alerts without making assumptions
      String? contextAlert;
      EmergencyType contextType = EmergencyType.other;
      if (_activeAlerts.isNotEmpty &&
          _activeAlerts.first.sourceType.isOfficial &&
          _activeAlerts.first.sourceName != null) {
        final top = _activeAlerts.first;
        contextAlert = '${top.title} [Source: ${top.sourceName}]';
        final titleLower = top.title.toLowerCase();
        if (titleLower.contains('flood') || titleLower.contains('rain')) {
          contextType = EmergencyType.flood;
        } else if (titleLower.contains('fire')) {
          contextType = EmergencyType.fire;
        } else if (titleLower.contains('quake')) {
          contextType = EmergencyType.earthquake;
        } else if (titleLower.contains('weather') ||
            titleLower.contains('storm') ||
            titleLower.contains('wind')) {
          contextType = EmergencyType.severeWeather;
        }
      }

      // 3. Construct description keeping facts, alerts, and inferences separate
      final descBuffer = StringBuffer(
        'QUICK SOS DISTRESS REPORT\n'
        'Citizen confirmed Quick SOS.',
      );

      if (location != null) {
        descBuffer.writeln(
          '\n• Location (${location.source.label}): '
          '${location.latitude.toStringAsFixed(4)}, ${location.longitude.toStringAsFixed(4)} '
          '(Captured ${location.ageDescription})',
        );
      } else {
        descBuffer.writeln(
          '\n• Location: Coordinates unavailable at submission time.',
        );
      }

      if (contextAlert != null) {
        descBuffer.writeln('• Contextual Area Warning: $contextAlert');
      }

      final now = DateTime.now();
      final quickReport = EmergencyReport(
        clientReportId: _uuid.v4(),
        isQuickSos: true,
        type: contextType,
        severity: Severity.critical,
        description: descBuffer.toString().trim(),
        location: location,
        createdAt: armedAt ?? now,
        updatedAt: now,
        syncState: SyncState.localOnly,
        verificationStatus: VerificationStatus.unverified,
        incidentStatus: IncidentStatus.reported,
      );

      final result = await _emergencyRepo.createReport(quickReport);
      _lastQuickSosReport = result;

      if (result.syncState == SyncState.serverAcknowledged) {
        _quickSosMessage =
            '⚡ Quick SOS received by server. Incident ID: ${result.incidentId ?? "Pending"}';
      } else if (result.syncState == SyncState.failedPermanently) {
        _quickSosMessage =
            'The server rejected Quick SOS. Review it in My Reports.';
      } else {
        _quickSosMessage =
            '⚡ Quick SOS saved on this device (offline queue). Will sync when reconnected.';
      }

      await loadDashboard();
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

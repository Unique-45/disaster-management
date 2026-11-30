import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../../data/repositories/alert_repository.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../models/app_alert.dart';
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
  bool _isLoading = false;
  String? _errorMessage;
  StreamSubscription<int>? _syncSub;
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
    loadDashboard();
  }

  void setConnectivity(ConnectivityStatus status) {
    final wasOffline = !_emergencyRepo.isOnline;
    _connectivity = status;
    final isOnline = status == ConnectivityStatus.online;
    _emergencyRepo.setOnline(isOnline);
    notifyListeners();

    if (wasOffline && isOnline) {
      // Reconnected: trigger automatic synchronization of pending offline reports
      syncPendingReports();
    }
  }

  Future<void> loadDashboard() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final incidents = await _emergencyRepo.getNearbyIncidents();
      final alerts = await _alertRepo.getAlerts();

      _recentIncidents = incidents.take(3).toList();
      _activeAlerts = alerts.where((a) => !a.isExpired).take(2).toList();
    } catch (e) {
      _errorMessage = 'Could not refresh dashboard data.';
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

  /// Feature B: Double-Click Quick SOS Action.
  /// Generates and immediately records an emergency report with available
  /// location and contextual disaster data without opening the detailed form.
  /// Prevents concurrent/duplicate submissions.
  Future<EmergencyReport?> triggerQuickSos() async {
    if (_isSubmittingQuickSos) return null;
    _isSubmittingQuickSos = true;
    _quickSosMessage = null;
    notifyListeners();

    try {
      // 1. Retrieve current location or last known location
      LocationSnapshot? location;
      final locService = _locationService;
      if (locService != null) {
        try {
          final perm = await locService.checkPermission();
          if (perm == LocationPermissionStatus.granted) {
            location = await locService.getCurrentLocation();
            location ??= await locService.getLastKnownLocation();
          } else {
            location = await locService.getLastKnownLocation();
          }
        } catch (_) {
          // Gracefully continue without location if unavailable
        }
      }

      // 2. Identify contextual disaster alerts without making assumptions
      String? contextAlert;
      EmergencyType contextType = EmergencyType.other;
      if (_activeAlerts.isNotEmpty) {
        final top = _activeAlerts.first;
        contextAlert = '${top.title} [Source: ${top.sourceName ?? "Official"}]';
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
        'Triggered instantly via double-click SOS action.',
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
        type: contextType,
        severity: Severity.critical,
        description: descBuffer.toString().trim(),
        location: location,
        createdAt: now,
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
      } else {
        _quickSosMessage =
            '⚡ Quick SOS saved on this device (offline queue). Will sync when reconnected.';
      }

      await loadDashboard();
      return result;
    } catch (e) {
      _quickSosMessage = 'Quick SOS failed: $e';
      return null;
    } finally {
      _isSubmittingQuickSos = false;
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _syncSub?.cancel();
    super.dispose();
  }
}

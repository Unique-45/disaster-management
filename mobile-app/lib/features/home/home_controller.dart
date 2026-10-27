import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../data/repositories/alert_repository.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../models/app_alert.dart';
import '../../models/emergency.dart';
import '../../models/sync_state.dart';

class HomeController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  final AlertRepository _alertRepo;

  ConnectivityStatus _connectivity = ConnectivityStatus.online;
  List<EmergencyReport> _recentIncidents = [];
  List<AppAlert> _activeAlerts = [];
  bool _isLoading = false;
  String? _errorMessage;
  StreamSubscription<int>? _syncSub;
  int _pendingSyncCount = 0;

  HomeController({
    required EmergencyRepository emergencyRepository,
    required AlertRepository alertRepository,
  }) : _emergencyRepo = emergencyRepository,
       _alertRepo = alertRepository {
    _init();
  }

  ConnectivityStatus get connectivity => _connectivity;
  List<EmergencyReport> get recentIncidents => _recentIncidents;
  List<AppAlert> get activeAlerts => _activeAlerts;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;
  int get pendingSyncCount => _pendingSyncCount;

  void _init() {
    _pendingSyncCount = _emergencyRepo.currentPendingSyncCount;
    _syncSub = _emergencyRepo.pendingSyncCountStream.listen((count) {
      _pendingSyncCount = count;
      notifyListeners();
    });
    loadDashboard();
  }

  void setConnectivity(ConnectivityStatus status) {
    _connectivity = status;
    notifyListeners();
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
    final myReports = await _emergencyRepo.getMyReports();
    for (final r in myReports) {
      if (r.syncState == SyncState.pending) {
        await _emergencyRepo.retrySyncReport(r.clientReportId);
      }
    }
    await loadDashboard();
  }

  @override
  void dispose() {
    _syncSub?.cancel();
    super.dispose();
  }
}

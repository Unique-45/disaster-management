import 'dart:async';

import '../data/repositories/emergency_repository.dart';
import '../models/emergency.dart';
import '../models/location_snapshot.dart';
import '../models/sync_state.dart';

class MockEmergencyRepository implements EmergencyRepository {
  final List<EmergencyReport> _myReports = [];
  final List<EmergencyReport> _nearbyIncidents = [];
  final _pendingCountController = StreamController<int>.broadcast();

  bool isSimulatedOnline;

  @override
  bool get isOnline => isSimulatedOnline;

  @override
  void setOnline(bool online) {
    isSimulatedOnline = online;
  }

  @override
  Future<List<EmergencyReport>> syncPendingReports() async {
    if (!isSimulatedOnline) return [];

    final pending = _myReports
        .where((r) =>
            r.syncState == SyncState.pending ||
            r.syncState == SyncState.retryRequired ||
            r.syncState == SyncState.localOnly)
        .toList();

    final synced = <EmergencyReport>[];
    for (final r in pending) {
      final index = _myReports.indexWhere(
          (item) => item.clientReportId == r.clientReportId);
      final serverId =
          'inc_${DateTime.now().millisecondsSinceEpoch.toString().substring(7)}';
      final updated = r.copyWith(
        incidentId: r.incidentId ?? serverId,
        syncState: SyncState.serverAcknowledged,
        verificationStatus: VerificationStatus.unverified,
        serverReceivedAt: DateTime.now().toIso8601String(),
        updatedAt: DateTime.now(),
      );
      if (index >= 0) {
        _myReports[index] = updated;
      }
      final nearbyIndex = _nearbyIncidents.indexWhere(
          (item) => item.clientReportId == r.clientReportId);
      if (nearbyIndex >= 0) {
        _nearbyIncidents[nearbyIndex] = updated;
      }
      synced.add(updated);
    }
    _notifyPendingCount();
    return synced;
  }

  MockEmergencyRepository({this.isSimulatedOnline = true}) {
    _populateInitialIncidents();
    _notifyPendingCount();
  }

  void _populateInitialIncidents() {
    final now = DateTime.now();

    // 1. Critical Flood Incident (matching README §2.4 and §6.1)
    _nearbyIncidents.add(
      EmergencyReport(
        clientReportId: 'mock_init_001',
        incidentId: 'inc_1001',
        type: EmergencyType.flood,
        severity: Severity.critical,
        description:
            'Flood water rising near low-lying houses. Main road flooded.',
        location: LocationSnapshot(
          latitude: 28.6139,
          longitude: 77.2090,
          accuracyMeters: 10.0,
          capturedAt: now.subtract(const Duration(minutes: 25)),
          source: LocationSource.gps,
          isCurrent: true,
        ),
        createdAt: now.subtract(const Duration(minutes: 25)),
        updatedAt: now.subtract(const Duration(minutes: 20)),
        syncState: SyncState.serverAcknowledged,
        verificationStatus: VerificationStatus.verified,
        incidentStatus: IncidentStatus.helpInProgress,
        serverReceivedAt: now
            .subtract(const Duration(minutes: 24))
            .toIso8601String(),
      ),
    );

    // 2. Road Blockage Incident
    _nearbyIncidents.add(
      EmergencyReport(
        clientReportId: 'mock_init_002',
        incidentId: 'inc_1002',
        type: EmergencyType.roadBlockage,
        severity: Severity.moderate,
        description:
            'Large fallen tree completely blocking the east-bound avenue.',
        location: LocationSnapshot(
          latitude: 28.6200,
          longitude: 77.2150,
          accuracyMeters: 15.0,
          capturedAt: now.subtract(const Duration(hours: 1)),
          source: LocationSource.gps,
          isCurrent: true,
        ),
        createdAt: now.subtract(const Duration(hours: 1)),
        updatedAt: now.subtract(const Duration(minutes: 50)),
        syncState: SyncState.serverAcknowledged,
        verificationStatus: VerificationStatus.underReview,
        incidentStatus: IncidentStatus.reported,
        serverReceivedAt: now
            .subtract(const Duration(minutes: 59))
            .toIso8601String(),
      ),
    );

    // 3. Building Damage / Collapse hazard (Unverified citizen report)
    _nearbyIncidents.add(
      EmergencyReport(
        clientReportId: 'mock_init_003',
        incidentId: 'inc_1003',
        type: EmergencyType.buildingCollapse,
        severity: Severity.high,
        description:
            'Structural cracks visible in community wall after tremors.',
        location: LocationSnapshot(
          latitude: 28.6110,
          longitude: 77.2050,
          accuracyMeters: 25.0,
          capturedAt: now.subtract(const Duration(hours: 3)),
          source: LocationSource.manual,
          isCurrent: false,
        ),
        createdAt: now.subtract(const Duration(hours: 3)),
        updatedAt: now.subtract(const Duration(hours: 3)),
        syncState: SyncState.serverAcknowledged,
        verificationStatus:
            VerificationStatus.unverified, // Explicitly unverified!
        incidentStatus: IncidentStatus.reported,
        serverReceivedAt: now
            .subtract(const Duration(hours: 3))
            .toIso8601String(),
      ),
    );
  }

  void _notifyPendingCount() {
    final pendingCount = _myReports
        .where((r) => r.syncState == SyncState.pending)
        .length;
    _pendingCountController.add(pendingCount);
  }

  @override
  Stream<int> get pendingSyncCountStream => _pendingCountController.stream;

  @override
  int get currentPendingSyncCount =>
      _myReports.where((r) => r.syncState == SyncState.pending).length;

  @override
  Future<EmergencyReport> createReport(EmergencyReport report) async {
    // 1. Always save locally first per README §2.2(3) & §7.2
    EmergencyReport savedReport;

    if (isSimulatedOnline) {
      // Simulate network roundtrip
      await Future.delayed(const Duration(milliseconds: 400));

      final serverIncidentId =
          'inc_${DateTime.now().millisecondsSinceEpoch.toString().substring(7)}';
      savedReport = report.copyWith(
        incidentId: serverIncidentId,
        syncState: SyncState.serverAcknowledged,
        verificationStatus: VerificationStatus
            .unverified, // Server acknowledgement is NOT verification!
        serverReceivedAt: DateTime.now().toIso8601String(),
        updatedAt: DateTime.now(),
      );
    } else {
      // Offline mode: saved on phone, waiting to sync
      savedReport = report.copyWith(
        syncState: SyncState.pending,
        verificationStatus: VerificationStatus.unverified,
        updatedAt: DateTime.now(),
      );
    }

    _myReports.insert(0, savedReport);
    _nearbyIncidents.insert(0, savedReport);
    _notifyPendingCount();

    return savedReport;
  }

  @override
  Future<List<EmergencyReport>> getMyReports() async {
    await Future.delayed(const Duration(milliseconds: 100));
    return List.unmodifiable(_myReports);
  }

  @override
  Future<List<EmergencyReport>> getNearbyIncidents({
    double? latitude,
    double? longitude,
    double radiusKm = 10.0,
  }) async {
    await Future.delayed(const Duration(milliseconds: 200));
    return List.unmodifiable(_nearbyIncidents);
  }

  @override
  Future<EmergencyReport?> getReportDetails(String id) async {
    await Future.delayed(const Duration(milliseconds: 100));
    try {
      return _nearbyIncidents.firstWhere(
        (r) => r.clientReportId == id || r.incidentId == id,
      );
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> retrySyncReport(String clientReportId) async {
    final index = _myReports.indexWhere(
      (r) => r.clientReportId == clientReportId,
    );
    if (index == -1) return;

    if (isSimulatedOnline) {
      final updated = _myReports[index].copyWith(
        incidentId:
            'inc_${DateTime.now().millisecondsSinceEpoch.toString().substring(7)}',
        syncState: SyncState.serverAcknowledged,
        serverReceivedAt: DateTime.now().toIso8601String(),
        updatedAt: DateTime.now(),
      );
      _myReports[index] = updated;

      // Update in nearby as well
      final nearbyIdx = _nearbyIncidents.indexWhere(
        (r) => r.clientReportId == clientReportId,
      );
      if (nearbyIdx != -1) {
        _nearbyIncidents[nearbyIdx] = updated;
      }
    }
    _notifyPendingCount();
  }

  void dispose() {
    _pendingCountController.close();
  }
}

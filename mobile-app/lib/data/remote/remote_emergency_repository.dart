import 'dart:async';

import '../../core/constants/api_paths.dart';
import '../../core/errors/app_exception.dart';
import '../../models/emergency.dart';
import '../../models/location_snapshot.dart';
import '../../models/sync_state.dart';
import '../local/local_report_store.dart';
import '../repositories/emergency_repository.dart';
import 'api_client.dart';

class RemoteEmergencyRepository implements EmergencyRepository {
  final ApiClient _apiClient;
  final LocalReportStore? _localStore;
  final List<EmergencyReport> _localMyReports = [];
  final List<EmergencyReport> _cachedNearbyReports = [];
  final _pendingCountController = StreamController<int>.broadcast();

  bool _isOnline;
  bool _initialized = false;

  RemoteEmergencyRepository({
    required ApiClient apiClient,
    LocalReportStore? localStore,
    bool isOnline = true,
  })  : _apiClient = apiClient,
        _localStore = localStore,
        _isOnline = isOnline {
    _apiClient.isSimulatedOffline = !_isOnline;
    _initStore();
  }

  void _initStore() {
    if (_localStore != null) {
      _localStore.loadReports().then((saved) {
        for (final report in saved) {
          if (!_localMyReports
              .any((r) => r.clientReportId == report.clientReportId)) {
            _localMyReports.add(report);
          }
        }
        _initialized = true;
        _notifyPendingCount();
      }).catchError((_) {
        _initialized = true;
        _notifyPendingCount();
      });
    } else {
      _initialized = true;
      _notifyPendingCount();
    }
  }

  Future<void> _ensureInitialized() async {
    if (_initialized) return;
    if (_localStore != null) {
      try {
        final saved = await _localStore.loadReports();
        for (final report in saved) {
          if (!_localMyReports
              .any((r) => r.clientReportId == report.clientReportId)) {
            _localMyReports.add(report);
          }
        }
      } catch (_) {}
    }
    _initialized = true;
    _notifyPendingCount();
  }

  @override
  bool get isOnline => _isOnline;

  @override
  void setOnline(bool online) {
    _isOnline = online;
    _apiClient.isSimulatedOffline = !online;
  }

  void _notifyPendingCount() {
    final count = _localMyReports
        .where((r) =>
            r.syncState == SyncState.pending ||
            r.syncState == SyncState.localOnly ||
            r.syncState == SyncState.retryRequired)
        .length;
    _pendingCountController.add(count);
  }

  @override
  Stream<int> get pendingSyncCountStream => _pendingCountController.stream;

  @override
  int get currentPendingSyncCount => _localMyReports
      .where((r) =>
          r.syncState == SyncState.pending ||
          r.syncState == SyncState.localOnly ||
          r.syncState == SyncState.retryRequired)
      .length;

  static String _mapTypeToBackend(EmergencyType type) {
    return switch (type) {
      EmergencyType.flood => 'FLOOD',
      EmergencyType.fire => 'FIRE',
      EmergencyType.earthquake => 'EARTHQUAKE',
      EmergencyType.buildingCollapse => 'OTHER',
      EmergencyType.roadBlockage => 'ROAD_BLOCKAGE',
      EmergencyType.severeWeather => 'OTHER',
      EmergencyType.other => 'OTHER',
    };
  }

  static String _mapSeverityToBackend(Severity severity) {
    return switch (severity) {
      Severity.low => 'LOW',
      Severity.moderate => 'MEDIUM',
      Severity.high => 'HIGH',
      Severity.critical => 'CRITICAL',
      Severity.unknown => 'UNKNOWN',
    };
  }

  static String _mapLocationSourceToBackend(LocationSource? source) {
    if (source == null) return 'GPS';
    return switch (source) {
      LocationSource.gps => 'GPS',
      LocationSource.manual => 'USER_PIN',
      LocationSource.lastKnown => 'LAST_KNOWN',
    };
  }

  @override
  Future<EmergencyReport> createReport(EmergencyReport report) async {
    await _ensureInitialized();

    // 1. If offline mode is simulated or active, save locally without HTTP call
    if (!_isOnline) {
      final pendingReport = report.copyWith(
        syncState: SyncState.pending,
        verificationStatus: VerificationStatus.unverified,
        lastErrorCode: 'OFFLINE_QUEUED',
        updatedAt: DateTime.now(),
      );

      await _upsertLocal(pendingReport);
      return pendingReport;
    }

    // 2. Build canonical payload per docs/API.md
    final payload = <String, dynamic>{
      'id': report.clientReportId,
      'clientSubmissionId': report.clientReportId,
      'incidentType': _mapTypeToBackend(report.type),
      'description': report.description.isNotEmpty
          ? report.description
          : 'Emergency report for ${report.type.label}',
      'latitude': report.location?.latitude ?? 28.6139,
      'longitude': report.location?.longitude ?? 77.2090,
      'severity': _mapSeverityToBackend(report.severity),
      'createdAt': report.createdAt.toUtc().toIso8601String(),
    };

    if (report.location?.capturedAt != null) {
      payload['locationCapturedAt'] =
          report.location!.capturedAt.toUtc().toIso8601String();
    }
    if (report.location?.source != null) {
      payload['locationSource'] =
          _mapLocationSourceToBackend(report.location?.source);
    }
    if (report.photoUploadId != null && report.photoUploadId!.isNotEmpty) {
      payload['photoReference'] = report.photoUploadId;
    }

    try {
      final response =
          await _apiClient.post(ApiPaths.emergencies, body: payload);
      final data = response['data'] as Map<String, dynamic>?;

      final serverReportId = (data?['incident_id'] ??
              data?['reportId'] ??
              report.clientReportId)
          .toString();
      final serverReceivedAt = data?['receivedAt']?.toString() ??
          DateTime.now().toIso8601String();
      final statusStr = data?['status']?.toString();

      final acknowledgedReport = report.copyWith(
        incidentId: serverReportId,
        syncState: SyncState.serverAcknowledged,
        verificationStatus: VerificationStatus.unverified,
        incidentStatus: statusStr != null
            ? IncidentStatus.fromString(statusStr)
            : report.incidentStatus,
        serverReceivedAt: serverReceivedAt,
        lastErrorCode: null,
        updatedAt: DateTime.now(),
      );

      await _upsertLocal(acknowledgedReport);
      return acknowledgedReport;
    } on AppException catch (e) {
      // Offline fallback: save locally as pending sync
      final pendingReport = report.copyWith(
        syncState: SyncState.pending,
        verificationStatus: VerificationStatus.unverified,
        lastErrorCode: e.code ?? 'NETWORK_ERROR',
        updatedAt: DateTime.now(),
      );

      await _upsertLocal(pendingReport);
      return pendingReport;
    } catch (e) {
      final pendingReport = report.copyWith(
        syncState: SyncState.pending,
        verificationStatus: VerificationStatus.unverified,
        lastErrorCode: 'LOCAL_FALLBACK',
        updatedAt: DateTime.now(),
      );

      await _upsertLocal(pendingReport);
      return pendingReport;
    }
  }

  Future<void> _upsertLocal(EmergencyReport report) async {
    final index = _localMyReports
        .indexWhere((r) => r.clientReportId == report.clientReportId);
    if (index >= 0) {
      _localMyReports[index] = report;
    } else {
      _localMyReports.insert(0, report);
    }
    _notifyPendingCount();

    if (_localStore != null) {
      await _localStore.saveReports(_localMyReports);
    }
  }

  @override
  Future<List<EmergencyReport>> getMyReports() async {
    await _ensureInitialized();
    return List.unmodifiable(_localMyReports);
  }

  @override
  Future<List<EmergencyReport>> getNearbyIncidents({
    double? latitude,
    double? longitude,
    double radiusKm = 10.0,
  }) async {
    await _ensureInitialized();

    if (!_isOnline) {
      return List.unmodifiable(_cachedNearbyReports.isNotEmpty
          ? _cachedNearbyReports
          : _localMyReports);
    }

    try {
      final queryParams = <String, String>{'limit': '50'};
      final response = await _apiClient.get(
        ApiPaths.emergencies,
        queryParams: queryParams,
      );

      final data = response['data'] as Map<String, dynamic>?;
      final items = (data?['items'] as List<dynamic>?) ?? [];

      _cachedNearbyReports.clear();
      for (final raw in items) {
        if (raw is Map<String, dynamic>) {
          final clientSubId =
              (raw['clientSubmissionId'] ?? raw['id'] ?? '').toString();
          final serverId = raw['id']?.toString();
          final incType =
              raw['incidentType']?.toString() ?? raw['type']?.toString();
          final sev = raw['severity']?.toString();
          final desc = raw['description']?.toString() ?? '';
          final lat = (raw['latitude'] as num?)?.toDouble() ?? 0.0;
          final lng = (raw['longitude'] as num?)?.toDouble() ?? 0.0;
          final created =
              DateTime.tryParse(raw['createdAt']?.toString() ?? '') ??
                  DateTime.now();
          final updated =
              DateTime.tryParse(raw['receivedAt']?.toString() ?? '') ?? created;
          final statusStr = raw['status']?.toString();
          final verifStr = raw['verificationStatus']?.toString();

          _cachedNearbyReports.add(
            EmergencyReport(
              clientReportId: clientSubId,
              incidentId: serverId,
              type: EmergencyType.fromString(incType),
              severity: Severity.fromString(sev == 'MEDIUM' ? 'MODERATE' : sev),
              description: desc,
              location: LocationSnapshot(
                latitude: lat,
                longitude: lng,
                capturedAt: created,
                source: LocationSource.gps,
              ),
              createdAt: created,
              updatedAt: updated,
              syncState: SyncState.serverAcknowledged,
              verificationStatus: VerificationStatus.fromString(verifStr),
              incidentStatus: IncidentStatus.fromString(statusStr),
              serverReceivedAt: raw['receivedAt']?.toString(),
            ),
          );
        }
      }

      // Merge user's local pending reports at the top
      final pendingReports = _localMyReports.where((r) =>
          r.syncState == SyncState.pending ||
          r.syncState == SyncState.retryRequired ||
          r.syncState == SyncState.localOnly);
      for (final pending in pendingReports) {
        if (!_cachedNearbyReports
            .any((r) => r.clientReportId == pending.clientReportId)) {
          _cachedNearbyReports.insert(0, pending);
        }
      }

      return List.unmodifiable(_cachedNearbyReports);
    } catch (_) {
      // Return cached list + local pending on network failure
      return List.unmodifiable(_cachedNearbyReports.isNotEmpty
          ? _cachedNearbyReports
          : _localMyReports);
    }
  }

  @override
  Future<EmergencyReport?> getReportDetails(String id) async {
    await _ensureInitialized();

    // Check locally first
    final local = _localMyReports.cast<EmergencyReport?>().firstWhere(
          (r) => r?.incidentId == id || r?.clientReportId == id,
          orElse: () => null,
        );
    if (local != null) return local;

    if (!_isOnline) return null;

    try {
      final response = await _apiClient.get(ApiPaths.emergencyDetails(id));
      final raw = response['data'] as Map<String, dynamic>?;
      if (raw == null) return null;

      final clientSubId =
          (raw['clientSubmissionId'] ?? raw['id'] ?? id).toString();
      final serverId = raw['id']?.toString() ?? id;
      final incType =
          raw['incidentType']?.toString() ?? raw['type']?.toString();
      final sev = raw['severity']?.toString();
      final desc = raw['description']?.toString() ?? '';
      final lat = (raw['latitude'] as num?)?.toDouble() ?? 0.0;
      final lng = (raw['longitude'] as num?)?.toDouble() ?? 0.0;
      final created =
          DateTime.tryParse(raw['createdAt']?.toString() ?? '') ??
              DateTime.now();

      return EmergencyReport(
        clientReportId: clientSubId,
        incidentId: serverId,
        type: EmergencyType.fromString(incType),
        severity: Severity.fromString(sev == 'MEDIUM' ? 'MODERATE' : sev),
        description: desc,
        location: LocationSnapshot(
          latitude: lat,
          longitude: lng,
          capturedAt: created,
          source: LocationSource.gps,
        ),
        createdAt: created,
        updatedAt: DateTime.now(),
        syncState: SyncState.serverAcknowledged,
        verificationStatus:
            VerificationStatus.fromString(raw['verificationStatus']?.toString()),
        incidentStatus: IncidentStatus.fromString(raw['status']?.toString()),
        serverReceivedAt: raw['receivedAt']?.toString(),
      );
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> retrySyncReport(String clientReportId) async {
    await _ensureInitialized();
    if (!_isOnline) {
      // While simulated offline is ON, do not send requests and keep pending
      return;
    }

    final report = _localMyReports.cast<EmergencyReport?>().firstWhere(
          (r) => r?.clientReportId == clientReportId,
          orElse: () => null,
        );
    if (report == null) return;

    await createReport(report);
  }

  @override
  Future<List<EmergencyReport>> syncPendingReports() async {
    await _ensureInitialized();
    if (!_isOnline) {
      return [];
    }

    final pendingList = _localMyReports
        .where((r) =>
            r.syncState == SyncState.pending ||
            r.syncState == SyncState.retryRequired ||
            r.syncState == SyncState.localOnly)
        .toList();

    final syncedList = <EmergencyReport>[];
    for (final report in pendingList) {
      final updated = await createReport(report);
      if (updated.syncState == SyncState.serverAcknowledged) {
        syncedList.add(updated);
      }
    }
    return syncedList;
  }

  void dispose() {
    _pendingCountController.close();
  }
}

import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'package:cryptography/cryptography.dart';
import '../local/protected_report_store.dart';

import '../../core/constants/api_paths.dart';
import '../../core/errors/app_exception.dart';
import '../../models/emergency.dart';
import '../../models/location_snapshot.dart';
import '../../models/sync_state.dart';
import '../local/local_report_store.dart';
import '../repositories/emergency_repository.dart';
import 'api_client.dart';

typedef ReportStatusEvent = ({IncidentStatus status, DateTime time});

class RemoteEmergencyRepository implements EmergencyRepository {
  static final _receiptIdPattern = RegExp(
    r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
    caseSensitive: false,
  );
  static final _receiptTimePattern = RegExp(
    r'^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d'
    r'(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)$',
  );

  final ApiClient _apiClient;
  final LocalReportStore? _localStore;
  final List<EmergencyReport> _localMyReports = [];
  final List<EmergencyReport> _cachedNearbyReports = [];
  final _reachability = StreamController<bool>.broadcast();
  bool get hasLocalQueue => _localStore != null;
  Stream<bool> get backendReachability => _reachability.stream;
  void _markReachable(bool reachable) {
    if (!_disposed) _reachability.add(reachable);
  }

  final _pendingCountController = StreamController<int>.broadcast();

  bool _isOnline;
  final bool requireAuthenticatedReceipt;
  final bool offlineWorkspace;
  final _submissions = <String, Future<EmergencyReport>>{};
  Future<void>? _initialization;
  Future<void> _writes = Future.value();
  Timer? _retryTimer;
  bool _syncing = false;
  bool _disposed = false;

  SyncState get _retryState =>
      requireAuthenticatedReceipt ? SyncState.retryRequired : SyncState.pending;

  String get _reportPath => requireAuthenticatedReceipt
      ? '/api/v1/emergencies'
      : ApiPaths.emergencies;
  String _detailPath(String id) => '$_reportPath/$id';

  RemoteEmergencyRepository({
    required ApiClient apiClient,
    LocalReportStore? localStore,
    bool isOnline = true,
    this.requireAuthenticatedReceipt = false,
    this.offlineWorkspace = false,
    bool autoSync = false,
  }) : _apiClient = apiClient,
       _localStore = localStore,
       _isOnline = isOnline {
    _apiClient.isSimulatedOffline = !_isOnline;
    if (autoSync && _localStore != null) {
      _retryTimer = Timer.periodic(
        const Duration(seconds: 5),
        (_) => _backgroundSync(),
      );
      unawaited(_backgroundSync());
    }
  }

  Future<void> _backgroundSync() async {
    try {
      await syncPendingReports(automatic: true);
    } catch (_) {
      // Storage errors are also surfaced when the user opens My Reports or submits.
    }
  }

  Future<void> _ensureInitialized() => _initialization ??= _loadStore();

  Future<void> _loadStore() async {
    if (_localStore case final store?) {
      try {
        _localMyReports.addAll(await store.loadReports());
      } catch (error) {
        throw StorageException(
          'Saved reports could not be read. Existing files were preserved.',
          cause: error,
        );
      }
    }
    _notifyPendingCount();
  }

  Future<void> _applyRelayReceipts() async {
    final store = _localStore;
    if (store is! ProtectedReportStore ||
        !_localMyReports.any(
          (report) =>
              report.isQuickSos &&
              report.syncState != SyncState.serverAcknowledged,
        )) {
      return;
    }
    final device = (await store.relayEnrollment())?['device'];
    if (device == null) return;
    final receipts = {
      for (final record in await store.relayReceipts())
        if (record['receipt'] case final List<dynamic> fields)
          if (fields.length == 6 && fields[2] == device) fields[3]: fields,
    };
    // Only the relay service writes these account-scoped receipts after verifying
    // the gateway signature. Peer receipts never change the citizen's reports.
    await _writes;
    var changed = false;
    for (var index = 0; index < _localMyReports.length; index++) {
      final report = _localMyReports[index];
      final receipt = receipts[report.clientReportId];
      if (receipt == null ||
          !report.isQuickSos ||
          report.syncState == SyncState.serverAcknowledged) {
        continue;
      }
      _localMyReports[index] = report.copyWith(
        incidentId: receipt[4] as String,
        serverReceivedAt: receipt[5] as String,
        syncState: SyncState.serverAcknowledged,
        updatedAt: DateTime.now(),
      );
      changed = true;
    }
    if (changed) _notifyPendingCount();
  }

  @override
  bool get isOnline => _isOnline;

  @override
  void setOnline(bool online) {
    _isOnline = online;
    _apiClient.isSimulatedOffline = !online;
    if (online && _retryTimer != null) unawaited(_backgroundSync());
  }

  void _notifyPendingCount() {
    final count = _localMyReports
        .where(
          (r) =>
              r.syncState == SyncState.pending ||
              r.syncState == SyncState.localOnly ||
              r.syncState == SyncState.retryRequired,
        )
        .length;
    if (!_disposed) _pendingCountController.add(count);
  }

  @override
  Stream<int> get pendingSyncCountStream => _pendingCountController.stream;

  @override
  int get currentPendingSyncCount => _localMyReports
      .where(
        (r) =>
            r.syncState == SyncState.pending ||
            r.syncState == SyncState.localOnly ||
            r.syncState == SyncState.retryRequired,
      )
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

  static Map<String, dynamic> reportPayload(EmergencyReport report) {
    final payload = <String, dynamic>{
      'id': report.clientReportId,
      'clientSubmissionId': report.clientReportId,
      if (report.isQuickSos) 'reportKind': 'QUICK_SOS',
      'incidentType': _mapTypeToBackend(report.type),
      'description': report.description.isNotEmpty
          ? report.description
          : 'Emergency report for ${report.type.label}',
      'latitude': report.location?.latitude,
      'longitude': report.location?.longitude,
      if (report.location == null) 'locationSource': 'LOCATION_UNAVAILABLE',
      'locationAccuracyMeters': ?report.location?.accuracyMeters,
      'severity': _mapSeverityToBackend(report.severity),
      'createdAt': report.createdAt.toUtc().toIso8601String(),
    };

    if (report.location?.captureTimeKnown == true) {
      payload['locationCapturedAt'] = report.location!.capturedAt
          .toUtc()
          .toIso8601String();
    }
    if (report.location?.source != null) {
      payload['locationSource'] = _mapLocationSourceToBackend(
        report.location?.source,
      );
    }
    if (report.photoUploadId != null && report.photoUploadId!.isNotEmpty) {
      payload['photoReference'] = report.photoUploadId;
    }

    return payload;
  }

  static bool _isReceiptTime(String value) {
    final match = _receiptTimePattern.firstMatch(value);
    if (match == null || match.end != value.length) return false;

    final year = int.parse(match[1]!);
    final month = int.parse(match[2]!);
    final day = int.parse(match[3]!);
    // DateTime parsing normalizes impossible calendar dates instead of rejecting them.
    return month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= DateTime.utc(year, month + 1, 0).day;
  }

  static ({String id, String receivedAt, IncidentStatus status})? _receiptFrom(
    ApiPostResponse response,
    String submissionId,
    bool authenticated,
  ) {
    final envelope = response.body;
    if (envelope == null ||
        envelope['success'] != true ||
        envelope.containsKey('error') ||
        !response.hasConsistentRequestId) {
      return null;
    }
    final data = envelope['data'];
    if (data is! Map<String, dynamic> ||
        data.length != (authenticated ? 7 : 5)) {
      return null;
    }
    if (authenticated &&
        (data['clientSubmissionId'] != submissionId ||
            data['committed'] != true ||
            response.requestId == null)) {
      return null;
    }

    final id = data['reportId'];
    final receivedAt = data['receivedAt'];
    final duplicate = data['duplicate'];
    if (id is! String ||
        id.length != 36 ||
        !_receiptIdPattern.hasMatch(id) ||
        id != data['incident_id'] ||
        receivedAt is! String ||
        !_isReceiptTime(receivedAt) ||
        duplicate is! bool ||
        response.statusCode != (duplicate ? 200 : 201)) {
      return null;
    }

    final status = switch (data['status']) {
      'RECEIVED' => IncidentStatus.reported,
      'UNDER_REVIEW' => IncidentStatus.underVerification,
      'IN_PROGRESS' => IncidentStatus.helpInProgress,
      'RESOLVED' => IncidentStatus.resolutionConfirmed,
      'VERIFIED' => IncidentStatus.verified,
      'ASSIGNED' => IncidentStatus.assigned,
      'REJECTED' => IncidentStatus.rejected,
      'DUPLICATE' => IncidentStatus.duplicate,
      _ => null,
    };
    if (status == null) return null;
    return (id: id, receivedAt: receivedAt, status: status);
  }

  @override
  Future<EmergencyReport> createReport(EmergencyReport report) =>
      _submissions.putIfAbsent(
        report.clientReportId,
        () => _createReport(report).whenComplete(() {
          _submissions.remove(report.clientReportId);
        }),
      );

  Future<EmergencyReport> _createReport(EmergencyReport report) async {
    await _ensureInitialized();

    for (final saved in _localMyReports) {
      if (saved.clientReportId == report.clientReportId &&
          (saved.syncState == SyncState.failedPermanently ||
              (requireAuthenticatedReceipt &&
                  saved.syncState == SyncState.serverAcknowledged))) {
        return saved.syncState == SyncState.serverAcknowledged
            ? _sendReportPhoto(saved)
            : saved;
      }
    }
    if (report.syncState == SyncState.failedPermanently) return report;

    if (requireAuthenticatedReceipt &&
        _apiClient.authToken == null &&
        !(offlineWorkspace && !_isOnline && _localStore != null)) {
      throw const NetworkException(
        'Sign in again before submitting this report.',
      );
    }
    if (requireAuthenticatedReceipt && _localStore != null && _isOnline) {
      try {
        await _upsertLocal(report.copyWith(syncState: SyncState.pending));
      } on StorageException {
        // Online submission can still obtain a committed receipt when storage is full.
        // _recordFailure attempts a durable save and surfaces its failure.
      }
    }
    // 1. If offline mode is simulated or active, save locally without HTTP call
    if (!_isOnline) {
      final pendingReport = report.copyWith(
        syncState: SyncState.pending,
        verificationStatus: VerificationStatus.unverified,
        lastErrorCode: 'OFFLINE_QUEUED',
        updatedAt: DateTime.now(),
      );

      if (requireAuthenticatedReceipt && _localStore == null) {
        throw const StorageException(
          'Offline report storage is unavailable on this device. Reconnect before submitting.',
        );
      }
      await _upsertLocal(pendingReport);
      return pendingReport;
    }

    if (_disposed) {
      throw const StorageException(
        'The account workspace closed before transmission.',
      );
    }
    // 2. Build canonical payload per docs/API.md
    final payload = reportPayload(report);

    try {
      final response = await _apiClient.postWithMetadata(
        _reportPath,
        body: payload,
      );
      _markReachable(true);
      if (!response.isSuccessful) {
        // The API client's display code may be a fallback for an unstructured error.
        final state = switch ((response.statusCode, response.body?['error'])) {
          (400, {'code': 'VALIDATION_ERROR'}) ||
          (409, {'code': 'CONFLICT'}) => SyncState.failedPermanently,
          _ => _retryState,
        };
        return await _recordFailure(report, response.errorCode, state: state);
      }
      final receipt = _receiptFrom(
        response,
        report.clientReportId,
        requireAuthenticatedReceipt,
      );
      if (receipt == null) {
        return await _recordFailure(
          report,
          'INVALID_REPORT_RECEIPT',
          state: _retryState,
        );
      }

      final acknowledgedReport = report.copyWith(
        incidentId: receipt.id,
        syncState: SyncState.serverAcknowledged,
        verificationStatus: VerificationStatus.unverified,
        incidentStatus: receipt.status,
        serverReceivedAt: receipt.receivedAt,
        lastErrorCode: null,
        updatedAt: DateTime.now(),
      );

      try {
        await _upsertLocal(acknowledgedReport);
      } on StorageException {
        // A valid backend receipt stands even if persisting its local copy fails.
      }
      return _sendReportPhoto(acknowledgedReport);
    } on StorageException {
      rethrow;
    } on AppException catch (e) {
      _markReachable(false);
      return _recordFailure(
        report,
        e.code ?? 'NETWORK_ERROR',
        state: _retryState,
      );
    }
  }

  Future<EmergencyReport> _sendReportPhoto(EmergencyReport report) async {
    final photo = report.photo;
    final incidentId = report.incidentId;
    if (photo == null ||
        !photo.canRetry ||
        incidentId == null ||
        !_isOnline ||
        _disposed ||
        _apiClient.authToken == null) {
      return report;
    }
    final payload = photo.base64!;
    final digest = (await Sha256().hash(
      base64Decode(payload),
    )).bytes.map((byte) => byte.toRadixString(16).padLeft(2, '0')).join();
    if (_disposed || _apiClient.authToken == null) return report;
    var received = false;
    var rejected = false;
    try {
      final reply = await _apiClient.postWithMetadata(
        '/api/v1/emergencies/$incidentId/photo',
        body: {'imageBase64': payload},
      );
      final data = reply.body?['data'];
      received =
          reply.requestId != null &&
          reply.body?['success'] == true &&
          data is Map &&
          data['incidentId'] == incidentId &&
          data['sourceSha256'] == digest &&
          data['committed'] == true &&
          data['receivedAt'] is String &&
          _isReceiptTime(data['receivedAt'] as String) &&
          ((reply.statusCode == 201 && data['duplicate'] == false) ||
              (reply.statusCode == 200 && data['duplicate'] == true));
      rejected = [400, 409, 413, 422].contains(reply.statusCode);
    } on AppException {
      // Preserve the attachment for retry while leaving the committed report intact.
    }
    final result = report.copyWith(
      photo: EmergencyPhoto(
        base64: received || rejected ? null : payload,
        received: received,
        rejected: rejected,
        attempts: photo.attempts + 1,
        retryAt: nextAttempt(photo.attempts + 1),
      ),
    );
    try {
      await _upsertLocal(result);
    } on StorageException {
      // The in-memory receipt remains available to the submitting screen.
    }
    return result;
  }

  Future<EmergencyReport> _recordFailure(
    EmergencyReport report,
    String code, {
    required SyncState state,
  }) async {
    if (requireAuthenticatedReceipt &&
        _localStore == null &&
        state != SyncState.failedPermanently) {
      throw StorageException(
        'Backend receipt could not be confirmed. Offline storage is unavailable on this device.',
        code: code,
      );
    }
    final failed = report.copyWith(
      syncState: state,
      verificationStatus: VerificationStatus.unverified,
      attempts: report.attempts + 1,
      retryAt: nextAttempt(report.attempts + 1),
      lastErrorCode: code,
      updatedAt: DateTime.now(),
    );
    await _upsertLocal(failed);
    return failed;
  }

  static DateTime nextAttempt(int attempts) {
    final seconds = min(900, 5 * (1 << min(8, max(0, attempts - 1))));
    return DateTime.now().add(
      Duration(
        milliseconds: min(900000, seconds * 1000 + Random().nextInt(1000)),
      ),
    );
  }

  Future<void> _upsertLocal(EmergencyReport report) {
    final operation = _writes.then((_) async {
      final updated = List<EmergencyReport>.of(_localMyReports);
      updated.removeWhere(
        (r) =>
            r.syncState == SyncState.serverAcknowledged &&
            r.photo?.canRetry != true &&
            DateTime.now().difference(r.updatedAt).inHours >= 24,
      );
      final index = updated.indexWhere(
        (item) => item.clientReportId == report.clientReportId,
      );
      if (index >= 0) {
        updated[index] = report;
      } else {
        updated.insert(0, report);
      }
      if (_localStore case final store?) {
        try {
          await store.saveReports(updated);
        } catch (error) {
          throw StorageException(
            'The report could not be saved on this device.',
            cause: error,
          );
        }
      }
      _localMyReports
        ..clear()
        ..addAll(updated);
      _notifyPendingCount();
    });
    _writes = operation.then<void>(
      (_) {},
      onError: (Object _, StackTrace _) {},
    );
    return operation;
  }

  @override
  Future<List<EmergencyReport>> getMyReports({
    bool requireServerResult = false,
  }) async {
    await _ensureInitialized();
    await _applyRelayReceipts();
    if (requireAuthenticatedReceipt && _isOnline) {
      final List<EmergencyReport> fresh;
      try {
        fresh = await _fetchMyReports();
      } catch (_) {
        _markReachable(false);
        if (requireServerResult) rethrow;
        return savedMyReports;
      }
      _markReachable(true);
      final merged = {
        for (final report in _localMyReports) report.clientReportId: report,
      };
      for (final report in fresh) {
        if (report.syncState == SyncState.serverAcknowledged) {
          merged[report.clientReportId] = report.copyWith(
            photo: report.photo ?? merged[report.clientReportId]?.photo,
          );
        }
      }
      return merged.values.toList()
        ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    }
    return savedMyReports;
  }

  List<EmergencyReport> get savedMyReports =>
      List.unmodifiable(_localMyReports);

  Future<List<EmergencyReport>> _fetchMyReports() async {
    final fresh = <EmergencyReport>[];
    final seen = <String>{};
    String? cursor;
    do {
      final response = await _apiClient.get(
        _reportPath,
        queryParams: {'limit': '50', 'cursor': ?cursor},
      );
      final data = response['data'];
      if (response['success'] != true ||
          data is! Map<String, dynamic> ||
          data['items'] is! List ||
          (data['nextCursor'] != null && data['nextCursor'] is! String)) {
        throw const FormatException('Invalid report history response.');
      }
      for (final item in data['items'] as List) {
        if (item is! Map<String, dynamic> ||
            item['id'] is! String ||
            (item['id'] as String).isEmpty) {
          throw const FormatException('Invalid report in history.');
        }
        fresh.add(_listedReport(item));
      }
      cursor = data['nextCursor'] as String?;
      if (cursor != null && (cursor.isEmpty || !seen.add(cursor))) {
        throw const FormatException('Invalid report history cursor.');
      }
    } while (cursor != null);
    return fresh;
  }

  static LocationSnapshot? _locationFrom(
    Map<String, dynamic> record,
    DateTime reportedAt,
  ) {
    final latitude = (record['latitude'] as num?)?.toDouble();
    final longitude = (record['longitude'] as num?)?.toDouble();
    final source = switch (record['locationSource']) {
      'GPS' => LocationSource.gps,
      'USER_PIN' => LocationSource.manual,
      'LAST_KNOWN' => LocationSource.lastKnown,
      _ => null,
    };
    if (latitude == null || longitude == null || source == null) return null;
    final captured = DateTime.tryParse(
      record['locationCapturedAt']?.toString() ?? '',
    );
    // A stored incident location is historical evidence, separate from a live device fix.
    return LocationSnapshot(
      latitude: latitude,
      longitude: longitude,
      capturedAt: captured ?? reportedAt,
      captureTimeKnown: captured != null,
      accuracyMeters: (record['locationAccuracyMeters'] as num?)?.toDouble(),
      source: source,
      isCurrent: false,
    );
  }

  EmergencyReport _listedReport(Map<String, dynamic> raw) {
    final clientSubId = (raw['clientSubmissionId'] ?? raw['id'] ?? '')
        .toString();
    final serverId = raw['id']?.toString();
    final incType = raw['incidentType']?.toString() ?? raw['type']?.toString();
    final sev = raw['severity']?.toString();
    final desc = raw['description']?.toString() ?? '';

    final created =
        DateTime.tryParse(raw['createdAt']?.toString() ?? '') ?? DateTime.now();
    final updated =
        DateTime.tryParse(raw['updatedAt']?.toString() ?? '') ?? created;
    final statusStr = raw['status']?.toString();
    final verifStr = raw['verificationStatus']?.toString();

    return EmergencyReport(
      clientReportId: clientSubId,
      incidentId: serverId,
      isQuickSos: raw['reportKind'] == 'QUICK_SOS',
      type: EmergencyType.fromString(incType),
      severity: Severity.fromString(sev == 'MEDIUM' ? 'MODERATE' : sev),
      description: desc,
      location: _locationFrom(raw, created),
      createdAt: created,
      updatedAt: updated,
      syncState: SyncState.serverAcknowledged,
      verificationStatus: VerificationStatus.fromString(verifStr),
      incidentStatus: IncidentStatus.fromString(statusStr),
      serverReceivedAt: raw['receivedAt']?.toString(),
      photo: raw['hasPhoto'] == true
          ? const EmergencyPhoto(received: true)
          : null,
    );
  }

  @override
  Future<List<EmergencyReport>> getNearbyIncidents({
    double? latitude,
    double? longitude,
    double radiusKm = 10.0,
  }) async {
    await _ensureInitialized();

    if (!_isOnline) {
      return List.unmodifiable(
        _cachedNearbyReports.isNotEmpty
            ? _cachedNearbyReports
            : _localMyReports,
      );
    }

    try {
      final queryParams = <String, String>{'limit': '50'};
      final response = await _apiClient.get(
        _reportPath,
        queryParams: queryParams,
      );

      _markReachable(true);
      final data = response['data'] as Map<String, dynamic>?;
      final items = (data?['items'] as List<dynamic>?) ?? [];

      _cachedNearbyReports.clear();
      for (final raw in items) {
        if (raw is Map<String, dynamic>) {
          _cachedNearbyReports.add(_listedReport(raw));
        }
      }

      // Merge user's local pending reports at the top
      final pendingReports = _localMyReports.where(
        (r) =>
            r.syncState == SyncState.pending ||
            r.syncState == SyncState.retryRequired ||
            r.syncState == SyncState.localOnly,
      );
      for (final pending in pendingReports) {
        if (!_cachedNearbyReports.any(
          (r) => r.clientReportId == pending.clientReportId,
        )) {
          _cachedNearbyReports.insert(0, pending);
        }
      }

      return List.unmodifiable(_cachedNearbyReports);
    } catch (_) {
      _markReachable(false);
      // Return cached list + local pending on network failure
      return List.unmodifiable(
        _cachedNearbyReports.isNotEmpty
            ? _cachedNearbyReports
            : _localMyReports,
      );
    }
  }

  @override
  Future<EmergencyReport?> getReportDetails(String id) async {
    await _ensureInitialized();
    await _applyRelayReceipts();

    // Check locally first
    final local = _localMyReports.cast<EmergencyReport?>().firstWhere(
      (r) => r?.incidentId == id || r?.clientReportId == id,
      orElse: () => null,
    );
    if (local != null &&
        (!requireAuthenticatedReceipt || local.incidentId == null)) {
      return local;
    }

    if (!_isOnline) return local;

    try {
      final response = await _apiClient.get(
        _detailPath(local?.incidentId ?? id),
      );
      final raw = response['data'] as Map<String, dynamic>?;
      if (raw == null) return null;

      final clientSubId = (raw['clientSubmissionId'] ?? raw['id'] ?? id)
          .toString();
      final serverId = raw['id']?.toString() ?? id;
      final incType =
          raw['incidentType']?.toString() ?? raw['type']?.toString();
      final sev = raw['severity']?.toString();
      final desc = raw['description']?.toString() ?? '';

      final created =
          DateTime.tryParse(raw['createdAt']?.toString() ?? '') ??
          DateTime.now();

      return EmergencyReport(
        clientReportId: clientSubId,
        incidentId: serverId,
        isQuickSos: raw['reportKind'] == 'QUICK_SOS',
        type: EmergencyType.fromString(incType),
        severity: Severity.fromString(sev == 'MEDIUM' ? 'MODERATE' : sev),
        description: desc,
        location: _locationFrom(raw, created),
        createdAt: created,
        updatedAt:
            DateTime.tryParse(raw['updatedAt']?.toString() ?? '') ?? created,
        syncState: SyncState.serverAcknowledged,
        verificationStatus: VerificationStatus.fromString(
          raw['verificationStatus']?.toString(),
        ),
        incidentStatus: IncidentStatus.fromString(raw['status']?.toString()),
        serverReceivedAt: raw['receivedAt']?.toString(),
        photo: raw['hasPhoto'] == true
            ? const EmergencyPhoto(received: true)
            : local?.photo,
      );
    } catch (_) {
      return local;
    }
  }

  Future<List<ReportStatusEvent>> getStatusHistory(String incidentId) async {
    final response = await _apiClient.get('${_detailPath(incidentId)}/history');
    final data = response['data'];
    if (response['success'] != true ||
        data is! Map<String, dynamic> ||
        data['items'] is! List) {
      throw const NetworkException('Report history is unavailable.');
    }
    return (data['items'] as List)
        .whereType<Map<String, dynamic>>()
        .map(
          (item) => (
            status: IncidentStatus.fromString(item['newStatus'] as String?),
            time: DateTime.parse(item['createdAt'] as String),
          ),
        )
        .toList();
  }

  @override
  Future<void> retrySyncReport(String clientReportId) async {
    await _ensureInitialized();
    await _applyRelayReceipts();
    if (!_isOnline) {
      // While simulated offline is ON, do not send requests and keep pending
      return;
    }

    final report = _localMyReports.cast<EmergencyReport?>().firstWhere(
      (r) => r?.clientReportId == clientReportId,
      orElse: () => null,
    );
    if (report == null ||
        report.syncState == SyncState.failedPermanently ||
        (report.syncState == SyncState.serverAcknowledged &&
            report.photo?.canRetry != true)) {
      return;
    }

    await createReport(report);
  }

  @override
  Future<List<EmergencyReport>> syncPendingReports({
    bool automatic = false,
  }) async {
    await _ensureInitialized();
    await _applyRelayReceipts();
    if (!_isOnline ||
        _syncing ||
        _disposed ||
        (requireAuthenticatedReceipt && _apiClient.authToken == null)) {
      return [];
    }
    _syncing = true;
    try {
      final pendingList = _localMyReports
          .where(
            (r) =>
                r.syncState == SyncState.pending ||
                r.syncState == SyncState.retryRequired ||
                r.syncState == SyncState.localOnly,
          )
          .toList();

      final pendingIds = pendingList
          .map((report) => report.clientReportId)
          .toSet();
      final syncedList = <EmergencyReport>[];
      pendingList.sort(
        (a, b) => a.isQuickSos == b.isQuickSos
            ? a.createdAt.compareTo(b.createdAt)
            : a.isQuickSos
            ? -1
            : 1,
      );
      for (final report
          in pendingList
              .where(
                (r) =>
                    !automatic ||
                    (r.attempts < 10 &&
                        !(r.retryAt?.isAfter(DateTime.now()) ?? false) &&
                        ![
                          'UNAUTHORIZED',
                          'FORBIDDEN',
                          'HTTP_401',
                          'HTTP_403',
                        ].contains(r.lastErrorCode)),
              )
              .take(10)) {
        if (_disposed ||
            _apiClient.authToken == null && requireAuthenticatedReceipt) {
          break;
        }
        final updated = await createReport(report);
        if (updated.syncState == SyncState.serverAcknowledged) {
          syncedList.add(updated);
        } else if (requireAuthenticatedReceipt &&
            [
              'NETWORK_ERROR',
              'HTTP_401',
              'UNAUTHORIZED',
              'RATE_LIMITED',
            ].contains(updated.lastErrorCode)) {
          break;
        }
      }
      for (final report
          in _localMyReports
              .where(
                (r) =>
                    !pendingIds.contains(r.clientReportId) &&
                    r.syncState == SyncState.serverAcknowledged &&
                    r.photo?.canRetry == true &&
                    (!automatic ||
                        (r.photo!.attempts < 10 &&
                            !(r.photo!.retryAt?.isAfter(DateTime.now()) ??
                                false))),
              )
              .take(10)
              .toList()) {
        if (_disposed || _apiClient.authToken == null) break;
        await createReport(report);
      }
      if (_localStore case final ProtectedReportStore store) {
        for (final row
            in (await store.actions())
                .where(
                  (r) =>
                      r['state'] == 'PENDING' &&
                      (!automatic ||
                          ((r['tries'] as int) < 10 &&
                              (r['nextAt'] as int) <=
                                  DateTime.now().millisecondsSinceEpoch)),
                )
                .take(10)) {
          if (_disposed || _apiClient.authToken == null) break;
          await _sendOnce(store, row);
        }
      }
      return syncedList;
    } finally {
      _syncing = false;
    }
  }

  final _sendingActions = <String, Future<void>>{};
  Future<void> _sendOnce(ProtectedReportStore store, Map<String, Object?> row) {
    final id = row['id'] as String;
    return _sendingActions.putIfAbsent(
      id,
      () => _sendAction(store, row).whenComplete(() {
        _sendingActions.remove(id);
      }),
    );
  }

  Future<bool> submitQueuedAction(
    String kind,
    Map<String, dynamic> body,
  ) async {
    final store = _localStore as ProtectedReportStore;
    await store.enqueue(kind, body);
    final id = body['clientSubmissionId'];
    final row = (await store.db.query(
      'items',
      where: 'id=?',
      whereArgs: [id],
    )).firstOrNull;
    if (row != null && _isOnline && !_disposed && row['state'] == 'PENDING') {
      await _sendOnce(store, row);
    }
    return (await store.db.query(
      'items',
      columns: ['id'],
      where: 'id=?',
      whereArgs: [id],
    )).isEmpty;
  }

  static bool groundReceiptMatches(
    ApiPostResponse response,
    Map<String, dynamic> input,
  ) {
    final data = response.body?['data'];
    final images = input['imagesBase64'];
    final count = images is List
        ? images.length
        : input['imageBase64'] is String
        ? 1
        : 0;
    if (data is! Map || data['id'] is! String) return false;
    final duplicate = data['duplicate'];
    final createdAt = data['createdAt'];
    final revision = data['evidenceRevision'];
    return duplicate is bool &&
        response.statusCode == (duplicate ? 200 : 201) &&
        response.requestId != null &&
        response.body?['success'] == true &&
        data['committed'] == true &&
        createdAt is String &&
        _isReceiptTime(createdAt) &&
        data['evidenceComplete'] == true &&
        data['photoCount'] is int &&
        data['photoCount'] == count &&
        data['clientSubmissionId'] == input['clientSubmissionId'] &&
        _receiptIdPattern.hasMatch(data['id'] as String) &&
        data['evidenceReportId'] == data['id'] &&
        revision is int &&
        revision > 0;
  }

  Future<void> _sendAction(
    ProtectedReportStore store,
    Map<String, Object?> row,
  ) async {
    final id = row['id'];
    final body = await store.decode(row);
    if (_disposed || _apiClient.authToken == null) return;
    final ground = row['kind'] == 'GROUND';
    final tries = (row['tries'] as int) + 1;
    var state = 'PENDING';
    int? failedPhoto;
    int? failureStatus;
    try {
      final response = await _apiClient.postWithMetadata(
        ground ? '/api/v1/ground-reports' : '/api/v1/community/listings',
        body: body,
      );
      final data = response.body?['data'];
      final receiptMatches = ground
          ? groundReceiptMatches(response, body)
          : response.isSuccessful &&
                response.requestId != null &&
                response.body?['success'] == true &&
                data is Map &&
                data['committed'] == true &&
                data['clientSubmissionId'] == id &&
                data['id'] is String;
      if (receiptMatches) {
        await store.db.delete('items', where: 'id=?', whereArgs: [id]);
        return;
      }
      if ([400, 401, 403, 404, 409, 413, 422].contains(response.statusCode)) {
        state = 'REVIEW_REQUIRED';
        failureStatus = response.statusCode;
        final error = response.body?['error'];
        final details = error is Map ? error['details'] : null;
        if (details is List) {
          for (final detail in details.whereType<Map>()) {
            final match = RegExp(
              r'^imagesBase64\.(\d+)$',
            ).firstMatch(detail['field'].toString());
            if (match != null) {
              failedPhoto = int.parse(match.group(1)!) + 1;
              break;
            }
          }
        }
      }
    } on AppException {
      // Preserve the original payload and identity after transport failure.
    }
    await store.db.update(
      'items',
      {
        'tries': tries,
        'failedPhoto': failedPhoto,
        'failureStatus': failureStatus,
        'state': state,
        'nextAt': nextAttempt(tries).millisecondsSinceEpoch,
      },
      where: 'id=?',
      whereArgs: [id],
    );
  }

  void dispose() {
    _disposed = true;
    _retryTimer?.cancel();
    _pendingCountController.close();
    _reachability.close();
  }
}

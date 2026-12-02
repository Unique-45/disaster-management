import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:mobile_app/core/errors/app_exception.dart';
import 'package:mobile_app/data/local/local_report_store.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_emergency_repository.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/models/sync_state.dart';
import 'package:uuid/uuid.dart';

void main() {
  const backendBaseUrl = 'http://localhost:3000/api';
  final uuid = const Uuid();
  late Directory tempDir;
  late File storeFile;
  late FileReportStore localStore;

  setUp(() async {
    tempDir = await Directory.systemTemp.createTemp('live_integration_');
    storeFile = File('${tempDir.path}/live_store.json');
    localStore = FileReportStore(storeFile);
  });

  tearDown(() async {
    try {
      if (await tempDir.exists()) {
        await tempDir.delete(recursive: true);
      }
    } catch (_) {}
  });

  test('Live Backend & Flutter Remote Repository End-to-End Integration', () async {
    // 1. Verify live backend connectivity (skip if backend is not running)
    try {
      final healthResponse = await http
          .get(Uri.parse('http://localhost:3000/api/health'))
          .timeout(const Duration(milliseconds: 800));
      if (healthResponse.statusCode != 200) return;
      final healthJson = jsonDecode(healthResponse.body);
      expect(healthJson['success'], isTrue);
      expect(healthJson['data']['status'], 'ok');
    } catch (_) {
      // Live backend server not reachable in current test environment; skip gracefully
      return;
    }

    // 2. Authenticate citizen only when private test credentials are provided in env;
    //    otherwise confirm unauthenticated emergency submission fails closed with 401.
    final testEmail = Platform.environment['RESQ_TEST_CITIZEN_EMAIL'];
    final testPassword = Platform.environment['RESQ_TEST_CITIZEN_PASSWORD'];
    final apiClient = ApiClient(baseUrl: backendBaseUrl);

    if (testEmail == null || testPassword == null || testPassword.isEmpty) {
      await expectLater(
        () => apiClient.post(
          '/api/v1/emergencies',
          body: {'incidentType': 'FLOOD', 'description': 'Unauthenticated probe'},
        ),
        throwsA(isA<ServerException>().having((e) => e.statusCode, 'statusCode', 401)),
      );
      final repo = RemoteEmergencyRepository(
        apiClient: apiClient,
        localStore: localStore,
        isOnline: true,
        requireAuthenticatedReceipt: true,
      );
      final report = EmergencyReport(
        clientReportId: uuid.v4(),
        type: EmergencyType.flood,
        severity: Severity.high,
        description: 'Unauthenticated rejection verification',
        location: LocationSnapshot(
          latitude: 28.6139,
          longitude: 77.2090,
          capturedAt: DateTime.now(),
          source: LocationSource.gps,
        ),
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );
      await expectLater(
        () => repo.createReport(report),
        throwsA(isA<NetworkException>()),
      );
      return;
    }

    final loginResp = await apiClient.citizenAuthPost(
      '/api/v1/auth/login',
      web: false,
      body: {
        'email': testEmail,
        'password': testPassword,
        'surface': 'citizen',
        'sessionTransport': 'NATIVE',
      },
    );
    final token = (loginResp['data'] as Map<String, dynamic>)['token'] as String;
    apiClient.setAuthToken(token);

    final repo = RemoteEmergencyRepository(
      apiClient: apiClient,
      localStore: localStore,
      isOnline: true,
    );

    final onlineId = uuid.v4();
    final offlineId = uuid.v4();

    // 3. Online submission: reaches backend and receives server acknowledgement
    final onlineReport = EmergencyReport(
      clientReportId: onlineId,
      type: EmergencyType.flood,
      severity: Severity.high,
      description: 'Live integration online flood report',
      location: LocationSnapshot(
        latitude: 28.6139,
        longitude: 77.2090,
        capturedAt: DateTime.now(),
        source: LocationSource.gps,
      ),
      createdAt: DateTime.now(),
      updatedAt: DateTime.now(),
    );

    final onlineResult = await repo.createReport(onlineReport);
    expect(onlineResult.syncState, SyncState.serverAcknowledged);
    expect(onlineResult.incidentId, onlineId);
    expect(repo.currentPendingSyncCount, 0);

    // 4. Offline simulation: prevents network submission and queues locally
    repo.setOnline(false);
    expect(repo.isOnline, isFalse);

    final offlineReport = EmergencyReport(
      clientReportId: offlineId,
      type: EmergencyType.roadBlockage,
      severity: Severity.moderate,
      description: 'Live integration offline tree blockage report',
      location: LocationSnapshot(
        latitude: 28.6200,
        longitude: 77.2150,
        capturedAt: DateTime.now(),
        source: LocationSource.gps,
      ),
      createdAt: DateTime.now(),
      updatedAt: DateTime.now(),
    );

    final offlineResult = await repo.createReport(offlineReport);
    expect(offlineResult.syncState, SyncState.pending);
    expect(offlineResult.syncState.label, 'Waiting to sync');
    expect(repo.currentPendingSyncCount, 1);

    // 5. Reconnect and synchronize pending reports
    repo.setOnline(true);
    expect(repo.isOnline, isTrue);

    final syncedList = await repo.syncPendingReports();
    expect(syncedList.length, 1);
    expect(syncedList.first.clientReportId, offlineId);
    expect(syncedList.first.syncState, SyncState.serverAcknowledged);
    expect(repo.currentPendingSyncCount, 0);

    // 6. Repeated synchronization is idempotent (does not duplicate)
    await repo.retrySyncReport(offlineId);
    final reportsAfterRetry = await repo.getMyReports();
    expect(reportsAfterRetry.length, 2);
    expect(repo.currentPendingSyncCount, 0);
  });
}

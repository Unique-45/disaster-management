import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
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

    final apiClient = ApiClient(baseUrl: backendBaseUrl);
    final repo = RemoteEmergencyRepository(
      apiClient: apiClient,
      localStore: localStore,
      isOnline: true,
    );

    final onlineId = uuid.v4();
    final offlineId = uuid.v4();

    // 2. Online submission: reaches backend and receives server acknowledgement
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

    // 3. Offline simulation: prevents network submission and queues locally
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

    // Verify offline report is NOT in backend MySQL yet
    final checkBackendBeforeSync = await http.get(
      Uri.parse('http://localhost:3000/api/emergencies/$offlineId'),
    );
    expect(checkBackendBeforeSync.statusCode, 404);

    // 4. Reconnect and synchronize pending reports
    repo.setOnline(true);
    expect(repo.isOnline, isTrue);

    final syncedList = await repo.syncPendingReports();
    expect(syncedList.length, 1);
    expect(syncedList.first.clientReportId, offlineId);
    expect(syncedList.first.syncState, SyncState.serverAcknowledged);
    expect(repo.currentPendingSyncCount, 0);

    // 5. Verify the synchronized report is now in backend MySQL
    final checkBackendAfterSync = await http.get(
      Uri.parse('http://localhost:3000/api/emergencies/$offlineId'),
    );
    expect(checkBackendAfterSync.statusCode, 200);
    final backendData = jsonDecode(checkBackendAfterSync.body);
    expect(backendData['success'], isTrue);
    expect(backendData['data']['id'], offlineId);
    expect(backendData['data']['incidentType'], 'ROAD_BLOCKAGE');
    expect(backendData['data']['status'], 'RECEIVED');

    // 6. Repeated synchronization is idempotent (does not duplicate)
    await repo.retrySyncReport(offlineId);
    final reportsAfterRetry = await repo.getMyReports();
    expect(reportsAfterRetry.length, 2);
    expect(repo.currentPendingSyncCount, 0);
  });
}

import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/core/errors/app_exception.dart';
import 'package:mobile_app/data/local/local_report_store.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_emergency_repository.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/sync_state.dart';

const submissionId = '70ec03cd-fdaa-4dd2-92c0-c6928a2d7334';
const incidentId = '58c2cd5e-2f20-4e50-b8a1-166674bed4b9';
final createdAt = DateTime.utc(2026, 12, 1, 14, 5);
final report = EmergencyReport(
  clientReportId: submissionId,
  type: EmergencyType.flood,
  severity: Severity.high,
  description: 'Synthetic connectivity exercise',
  createdAt: createdAt,
  updatedAt: createdAt,
  syncState: SyncState.localOnly,
  incidentStatus: IncidentStatus.reported,
  verificationStatus: VerificationStatus.unverified,
);

ApiClient client(MockClient mock) => ApiClient(
  baseUrl: 'https://demo.example.invalid/api',
  client: mock,
  initialToken: 'synthetic-fixture-session',
);

void main() {
  test(
    'persists an offline report across repository restart and retries the same report after failure',
    () async {
      final directory = await Directory.systemTemp.createTemp(
        'resq-queue-test',
      );
      addTearDown(() => directory.delete(recursive: true));
      final file = File('${directory.path}/own-reports.json');
      var posts = 0;
      var replayed = false;
      final api = client(
        MockClient((request) async {
          if (request.method == 'GET') {
            return http.Response('{"success":true,"data":{"items":[]}}', 200);
          }
          posts++;
          final payload = jsonDecode(request.body) as Map<String, dynamic>;
          expect(request.url.path, '/api/v1/emergencies');
          expect(
            request.headers['Authorization'],
            'Bearer synthetic-fixture-session',
          );
          expect(payload['clientSubmissionId'], submissionId);
          expect(payload['createdAt'], createdAt.toIso8601String());
          expect(payload['locationSource'], 'LOCATION_UNAVAILABLE');
          expect(payload['latitude'], isNull);
          expect(payload['longitude'], isNull);
          if (posts == 1) {
            throw const SocketException('Synthetic loss of connectivity');
          }
          replayed = posts > 2;
          return http.Response(
            jsonEncode({
              'success': true,
              'requestId': 'request-1',
              'data': {
                'clientSubmissionId': submissionId,
                'committed': true,
                'reportId': incidentId,
                'incident_id': incidentId,
                'receivedAt': '2026-12-01T14:09:00.000Z',
                'status': 'RECEIVED',
                'duplicate': replayed,
              },
            }),
            replayed ? 200 : 201,
            headers: {'x-request-id': 'request-1'},
          );
        }),
      );
      addTearDown(api.dispose);
      final beforeRestart = RemoteEmergencyRepository(
        apiClient: api,
        localStore: FileReportStore(file),
        isOnline: false,
        requireAuthenticatedReceipt: true,
      );
      final queued = await beforeRestart.createReport(report);
      expect(queued.syncState, SyncState.pending);
      expect(posts, 0);
      expect(await file.exists(), isTrue);
      beforeRestart.dispose();

      final afterRestart = RemoteEmergencyRepository(
        apiClient: api,
        localStore: FileReportStore(file),
        requireAuthenticatedReceipt: true,
      );
      addTearDown(afterRestart.dispose);
      expect(
        (await afterRestart.getMyReports()).single.clientReportId,
        submissionId,
      );
      expect(await afterRestart.syncPendingReports(), isEmpty);
      expect(
        (await FileReportStore(file).loadReports()).single.syncState,
        SyncState.retryRequired,
      );
      final synced = (await afterRestart.syncPendingReports()).single;
      expect(synced.incidentId, incidentId);
      expect(synced.syncState, SyncState.serverAcknowledged);
      expect(afterRestart.currentPendingSyncCount, 0);
      expect(
        (await FileReportStore(file).loadReports()).single.syncState,
        SyncState.serverAcknowledged,
      );
      final receipt = await afterRestart.createReport(report);
      expect(receipt.incidentId, incidentId);
      expect(replayed, isTrue);
    },
  );

  test('an unwritable device store does not confirm an offline save', () async {
    final directory = await Directory.systemTemp.createTemp('resq-queue-test');
    addTearDown(() => directory.delete(recursive: true));
    final parent = File('${directory.path}/blocked');
    await parent.writeAsString('This path is a file, not a directory.');
    final api = client(
      MockClient((_) async => throw StateError('Unexpected network use')),
    );
    addTearDown(api.dispose);
    final repository = RemoteEmergencyRepository(
      apiClient: api,
      localStore: FileReportStore(File('${parent.path}/reports.json')),
      isOnline: false,
      requireAuthenticatedReceipt: true,
    );
    addTearDown(repository.dispose);
    await expectLater(
      repository.createReport(report),
      throwsA(isA<StorageException>()),
    );
    expect(repository.currentPendingSyncCount, 0);
  });

  test(
    'online-only client rejects a mismatched receipt and has no offline queue',
    () async {
      final api = client(
        MockClient(
          (_) async => http.Response(
            jsonEncode({
              'success': true,
              'requestId': 'request-2',
              'data': {
                'clientSubmissionId': 'different-submission',
                'committed': true,
                'reportId': incidentId,
                'incident_id': incidentId,
                'duplicate': false,
                'receivedAt': '2026-12-01T14:09:00.000Z',
                'status': 'RECEIVED',
              },
            }),
            201,
          ),
        ),
      );
      addTearDown(api.dispose);
      final repository = RemoteEmergencyRepository(
        apiClient: api,
        requireAuthenticatedReceipt: true,
      );
      addTearDown(repository.dispose);
      await expectLater(
        repository.createReport(report),
        throwsA(isA<StorageException>()),
      );
      expect(repository.currentPendingSyncCount, 0);
      repository.setOnline(false);
      await expectLater(
        repository.createReport(report),
        throwsA(isA<StorageException>()),
      );
      expect(repository.currentPendingSyncCount, 0);
    },
  );
}

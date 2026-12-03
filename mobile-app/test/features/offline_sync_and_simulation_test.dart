import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/local/local_report_store.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_emergency_repository.dart';
import 'package:mobile_app/features/home/home_controller.dart';
import 'package:mobile_app/features/report_emergency/report_emergency_controller.dart';
import 'package:mobile_app/mock/mock_alert_repository.dart';
import 'package:mobile_app/mock/mock_emergency_repository.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/models/sync_state.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:mobile_app/services/photo_service.dart';
import 'package:mobile_app/services/speech_service.dart';

void main() {
  test(
    'Quick SOS uses finished advisory context without waiting for weather',
    () async {
      final unresolvedWeather = Completer<http.Response>();
      final areaArrived = Completer<void>();
      final position = MockLocationService();
      final time = DateTime.now().subtract(const Duration(seconds: 1));
      position.setMockLocation(
        LocationSnapshot(
          latitude: 12.3456,
          longitude: 45.6789,
          capturedAt: time,
        ),
      );
      final provider = ApiClient(
        baseUrl: 'https://fixture.example.invalid/api',
        initialToken: 'exercise-session',
        client: MockClient((request) async {
          if (request.url.path.endsWith('/weather/current')) {
            expect(jsonDecode(request.body)['latitude'], 12.35);
            return unresolvedWeather.future;
          }
          areaArrived.complete();
          return http.Response(
            jsonEncode({
              'success': true,
              'data': {
                'items': [
                  {
                    'sourceKind': 'PLATFORM_AUTHORITY',
                    'status': 'PUBLISHED',
                    'source': 'Scoped authority',
                    'title': 'River advisory',
                    'type': 'FLOOD',
                    'severity': 'MEDIUM',
                    'publishedAt': time.toIso8601String(),
                    'expiresAt': time
                        .add(const Duration(hours: 1))
                        .toIso8601String(),
                  },
                ],
              },
            }),
            200,
            headers: {'content-type': 'application/json'},
          );
        }),
      );
      final controller = HomeController(
        emergencyRepository: MockEmergencyRepository(isSimulatedOnline: true),
        alertRepository: MockAlertRepository(),
        locationService: position,
        apiClient: provider,
      );
      addTearDown(provider.dispose);
      addTearDown(controller.dispose);
      var armed = true;
      final prepared = controller.prepareQuickSos(time, () => armed);
      await areaArrived.future;
      await Future<void>.delayed(Duration.zero);
      armed = false;
      final result = await controller
          .triggerQuickSos(prepared: prepared)
          .timeout(const Duration(seconds: 2));
      expect(result?.type, EmergencyType.flood);
      expect(result?.severity, Severity.unknown);
      expect(result?.createdAt, time);
      expect(result?.description, contains('River advisory'));
      expect(result?.description, isNot(contains('12.3456')));
      expect(result?.description, isNot(contains('Advisory weather')));
      expect(unresolvedWeather.isCompleted, isFalse);
      unresolvedWeather.complete(http.Response('{}', 503));
    },
  );

  const createdIncidentId = '550e8400-e29b-41d4-a716-446655440100';
  const replayIncidentId = '550e8400-e29b-41d4-a716-446655440777';
  late Directory tempDir;
  late File storeFile;
  late FileReportStore localStore;
  int httpCallCount = 0;
  final List<http.Request> capturedRequests = [];

  setUp(() async {
    httpCallCount = 0;
    capturedRequests.clear();
    tempDir = await Directory.systemTemp.createTemp('offline_sync_test_');
    storeFile = File('${tempDir.path}/test_reports.json');
    localStore = FileReportStore(storeFile);
  });

  tearDown(() async {
    try {
      if (await tempDir.exists()) {
        await tempDir.delete(recursive: true);
      }
    } catch (_) {}
  });

  http.Client createMockHttpClient({
    Map<String, dynamic>? customResponseData,
    int statusCode = 201,
  }) {
    return MockClient((request) async {
      httpCallCount++;
      capturedRequests.add(request);

      final responseBody = {
        'success': true,
        'data':
            customResponseData ??
            {
              'incident_id': createdIncidentId,
              'reportId': createdIncidentId,
              'status': 'RECEIVED',
              'receivedAt': DateTime.now().toUtc().toIso8601String(),
              'duplicate': false,
            },
        'requestId': 'req-test-uuid',
      };

      return http.Response(
        jsonEncode(responseBody),
        statusCode,
        headers: {'x-request-id': 'req-test-uuid'},
      );
    });
  }

  group('Offline Synchronization & Connection Simulation Verification', () {
    test(
      '1. Report submitted online sends HTTP request and becomes serverAcknowledged',
      () async {
        final mockClient = createMockHttpClient(statusCode: 201);
        final apiClient = ApiClient(
          baseUrl: 'http://127.0.0.1:3000/api',
          client: mockClient,
        );
        final repo = RemoteEmergencyRepository(
          apiClient: apiClient,
          localStore: localStore,
          isOnline: true,
        );

        final controller = ReportEmergencyController(
          emergencyRepository: repo,
          locationService: MockLocationService(),
          photoService: MockPhotoService(),
          speechService: MockSpeechService(),
        );

        controller.setType(EmergencyType.flood);
        controller.setSeverity(Severity.high);
        controller.setDescription(
          'Severe urban flooding near downtown avenue.',
        );

        final success = await controller.submitReport();

        expect(success, isTrue);
        expect(httpCallCount, 1);
        expect(capturedRequests.first.url.path, '/api/emergencies');

        final result = controller.submissionResult!;
        expect(result.syncState, SyncState.serverAcknowledged);
        expect(result.incidentId, createdIncidentId);
        expect(result.verificationStatus, VerificationStatus.unverified);
        expect(repo.currentPendingSyncCount, 0);
      },
    );

    test(
      '2. Report submitted while offline does NOT send HTTP request, is saved locally with SyncState.pending',
      () async {
        final mockClient = createMockHttpClient();
        final apiClient = ApiClient(
          baseUrl: 'http://127.0.0.1:3000/api',
          client: mockClient,
        );
        final repo = RemoteEmergencyRepository(
          apiClient: apiClient,
          localStore: localStore,
          isOnline: false, // Connection Simulation: OFFLINE
        );

        final controller = ReportEmergencyController(
          emergencyRepository: repo,
          locationService: MockLocationService(),
          photoService: MockPhotoService(),
          speechService: MockSpeechService(),
        );

        controller.setType(EmergencyType.earthquake);
        controller.setSeverity(Severity.critical);
        controller.setDescription('Structural wall collapsed after tremors.');

        final success = await controller.submitReport();

        expect(success, isTrue);
        // Crucial requirement: ZERO HTTP requests sent to backend
        expect(httpCallCount, 0);
        expect(capturedRequests, isEmpty);

        final result = controller.submissionResult!;
        expect(result.syncState, SyncState.pending);
        expect(result.syncState.label, 'Waiting to sync');
        expect(result.incidentId, isNull);
        expect(result.serverReceivedAt, isNull);
        expect(repo.currentPendingSyncCount, 1);
      },
    );

    test(
      '3. Quick SOS while offline does NOT call backend, is queued locally with user message',
      () async {
        final mockClient = createMockHttpClient();
        final apiClient = ApiClient(
          baseUrl: 'http://127.0.0.1:3000/api',
          client: mockClient,
        );
        final repo = RemoteEmergencyRepository(
          apiClient: apiClient,
          localStore: localStore,
          isOnline: false, // Connection Simulation: OFFLINE
        );

        final homeController = HomeController(
          emergencyRepository: repo,
          alertRepository: MockAlertRepository(),
          locationService: MockLocationService(),
        );

        expect(homeController.connectivity, ConnectivityStatus.offline);

        final sosResult = await homeController.triggerQuickSos();

        expect(sosResult, isNotNull);
        // Crucial requirement: ZERO HTTP requests sent to backend
        expect(httpCallCount, 0);
        expect(capturedRequests, isEmpty);

        expect(sosResult!.syncState, SyncState.pending);
        expect(sosResult.clientReportId, isNotEmpty);
        expect(homeController.pendingSyncCount, 1);
        expect(homeController.quickSosMessage, contains('Saved on this device, pending retry.'));
      },
    );

    test(
      '4. Offline reports are stored locally and retrievable via getMyReports()',
      () async {
        final mockClient = createMockHttpClient();
        final apiClient = ApiClient(
          baseUrl: 'http://127.0.0.1:3000/api',
          client: mockClient,
        );
        final repo = RemoteEmergencyRepository(
          apiClient: apiClient,
          localStore: localStore,
          isOnline: false,
        );

        final report = EmergencyReport(
          clientReportId: 'client-offline-uuid-444',
          type: EmergencyType.fire,
          severity: Severity.high,
          description: 'Fire in electrical substation behind market.',
          createdAt: DateTime.now(),
          updatedAt: DateTime.now(),
        );

        await repo.createReport(report);

        expect(httpCallCount, 0);

        final myReports = await repo.getMyReports();
        expect(myReports.length, 1);
        expect(myReports.first.clientReportId, 'client-offline-uuid-444');
        expect(myReports.first.syncState, SyncState.pending);
        expect(myReports.first.syncState.label, 'Waiting to sync');
      },
    );

    test(
      '5. Retrying sync while offline does NOT send HTTP request and leaves report in pending state',
      () async {
        final mockClient = createMockHttpClient();
        final apiClient = ApiClient(
          baseUrl: 'http://127.0.0.1:3000/api',
          client: mockClient,
        );
        final repo = RemoteEmergencyRepository(
          apiClient: apiClient,
          localStore: localStore,
          isOnline: false, // OFFLINE
        );

        final report = EmergencyReport(
          clientReportId: 'client-offline-uuid-555',
          type: EmergencyType.roadBlockage,
          severity: Severity.moderate,
          description: 'Blocked bypass road near school.',
          createdAt: DateTime.now(),
          updatedAt: DateTime.now(),
        );

        await repo.createReport(report);
        expect(httpCallCount, 0);

        // Trigger retry while still offline
        await repo.retrySyncReport('client-offline-uuid-555');

        // Zero HTTP calls permitted
        expect(httpCallCount, 0);

        final myReports = await repo.getMyReports();
        expect(myReports.first.syncState, SyncState.pending);
        expect(repo.currentPendingSyncCount, 1);
      },
    );

    test(
      '6. Switching from offline to online synchronizes pending reports to backend',
      () async {
        final mockClient = createMockHttpClient(statusCode: 201);
        final apiClient = ApiClient(
          baseUrl: 'http://127.0.0.1:3000/api',
          client: mockClient,
        );
        final repo = RemoteEmergencyRepository(
          apiClient: apiClient,
          localStore: localStore,
          isOnline: false, // Start OFFLINE
        );

        final homeController = HomeController(
          emergencyRepository: repo,
          alertRepository: MockAlertRepository(),
          locationService: MockLocationService(),
        );

        expect(homeController.connectivity, ConnectivityStatus.offline);

        // Submit report while offline
        final report = EmergencyReport(
          clientReportId: 'client-offline-uuid-666',
          type: EmergencyType.flood,
          severity: Severity.critical,
          description: 'Water breached storm drainage.',
          createdAt: DateTime.now(),
          updatedAt: DateTime.now(),
        );
        await repo.createReport(report);

        expect(httpCallCount, 0);
        expect(repo.currentPendingSyncCount, 1);

        // Now user toggles connection simulation from OFFLINE to ONLINE in settings
        await homeController.setConnectivity(ConnectivityStatus.online);

        // Let async syncPendingReports complete
        await pumpEventQueue();

        // HTTP POST was triggered to synchronize the pending report to backend
        final postRequests = capturedRequests
            .where((r) => r.method == 'POST')
            .toList();
        expect(postRequests.length, 1);
        expect(postRequests.first.url.path, '/api/emergencies');
        final requestBody = jsonDecode(postRequests.first.body);
        expect(requestBody['clientSubmissionId'], 'client-offline-uuid-666');

        final myReports = await repo.getMyReports();
        expect(myReports.first.syncState, SyncState.serverAcknowledged);
        expect(myReports.first.incidentId, createdIncidentId);
        expect(repo.currentPendingSyncCount, 0);
      },
    );

    test('7. Manual retry preserves a previously acknowledged report', () async {
      // The first received response may itself be an idempotent backend replay.
      final mockClient = createMockHttpClient(
        customResponseData: {
          'incident_id': replayIncidentId,
          'reportId': replayIncidentId,
          'status': 'RECEIVED',
          'receivedAt': '2026-11-01T02:00:00.000Z',
          'duplicate': true,
        },
        statusCode: 200,
      );

      final apiClient = ApiClient(
        baseUrl: 'http://127.0.0.1:3000/api',
        client: mockClient,
      );
      final repo = RemoteEmergencyRepository(
        apiClient: apiClient,
        localStore: localStore,
        isOnline: true,
      );

      final report = EmergencyReport(
        clientReportId: 'client-idempotent-uuid-777',
        type: EmergencyType.fire,
        severity: Severity.critical,
        description: 'Gas leak reported near apartment block.',
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );

      // First sync
      final firstResult = await repo.createReport(report);
      expect(httpCallCount, 1);
      expect(firstResult.syncState, SyncState.serverAcknowledged);
      expect(firstResult.incidentId, replayIncidentId);

      await repo.retrySyncReport('client-idempotent-uuid-777');
      expect(httpCallCount, 1);
      final body = jsonDecode(capturedRequests.single.body);
      expect(body['clientSubmissionId'], 'client-idempotent-uuid-777');

      // Local list has only 1 report, properly acknowledged
      final myReports = await repo.getMyReports();
      expect(myReports.length, 1);
      expect(myReports.first.clientReportId, 'client-idempotent-uuid-777');
      expect(myReports.first.incidentId, replayIncidentId);
      expect(myReports.first.syncState, SyncState.serverAcknowledged);
      expect(repo.currentPendingSyncCount, 0);
    });

    test(
      '8. Pending reports survive app restart (simulated repository restart)',
      () async {
        final mockClient = createMockHttpClient();
        final apiClient = ApiClient(
          baseUrl: 'http://127.0.0.1:3000/api',
          client: mockClient,
        );

        // First app session: repository creates an offline pending report
        {
          final repo1 = RemoteEmergencyRepository(
            apiClient: apiClient,
            localStore: localStore,
            isOnline: false,
          );

          final report = EmergencyReport(
            clientReportId: 'persistent-uuid-888',
            type: EmergencyType.buildingCollapse,
            severity: Severity.critical,
            description: 'Structural cracks widening on retaining wall.',
            location: LocationSnapshot(
              latitude: 28.6139,
              longitude: 77.2090,
              capturedAt: DateTime.now(),
              source: LocationSource.gps,
            ),
            createdAt: DateTime.now(),
            updatedAt: DateTime.now(),
          );

          await repo1.createReport(report);
          expect(repo1.currentPendingSyncCount, 1);
        }

        // Verify file was written to disk
        expect(await storeFile.exists(), isTrue);
        final fileContents = await storeFile.readAsString();
        expect(fileContents, contains('persistent-uuid-888'));
        expect(fileContents, contains('PENDING'));

        // Second app session (App restart simulation: new repository instance with new memory)
        {
          final repo2 = RemoteEmergencyRepository(
            apiClient: apiClient,
            localStore: localStore,
            isOnline: false,
          );

          // Fetch reports in the new session
          final loadedReports = await repo2.getMyReports();

          expect(loadedReports.length, 1);
          final loaded = loadedReports.first;
          expect(loaded.clientReportId, 'persistent-uuid-888');
          expect(loaded.type, EmergencyType.buildingCollapse);
          expect(loaded.severity, Severity.critical);
          expect(loaded.syncState, SyncState.pending);
          expect(loaded.incidentId, isNull);
          expect(loaded.serverReceivedAt, isNull);
          expect(loaded.syncState.label, 'Waiting to sync');
          expect(loaded.location, isNotNull);
          expect(loaded.location!.latitude, 28.6139);
          expect(repo2.currentPendingSyncCount, 1);
        }
      },
    );
  });
}

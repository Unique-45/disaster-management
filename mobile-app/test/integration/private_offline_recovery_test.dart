import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:mobile_app/data/local/protected_report_store.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_emergency_repository.dart';
import 'package:mobile_app/features/settings/citizen_credential_store.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/sync_state.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:uuid/uuid.dart';

// Host-only fixture. The underlying client still uses real HTTP.
class _LoseFirstCommitReply extends http.BaseClient {
  final _wire = http.Client();
  final bodies = <String, List<String>>{};
  final statuses = <String, List<int>>{};

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final tracked =
        request.method == 'POST' &&
        (request.url.path.endsWith('/emergencies') ||
            request.url.path.endsWith('/ground-reports') ||
            request.url.path.endsWith('/photo'));
    if (tracked) {
      bodies
          .putIfAbsent(request.url.path, () => [])
          .add((request as http.Request).body);
    }
    final response = await _wire.send(request);
    if (tracked) {
      final replies = statuses.putIfAbsent(request.url.path, () => []);
      replies.add(response.statusCode);
      if (replies.length == 1 && response.statusCode == 201) {
        await response.stream.drain<void>();
        throw const SocketException(
          'Fixture discards the response after commit',
        );
      }
    }
    return response;
  }

  @override
  void close() => _wire.close();
}

class _FixtureVault implements CitizenCredentialStore {
  String? value;

  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String v) async => value = v;
  @override
  Future<void> delete() async => value = null;
}

void main() {
  final fixture = Platform.environment['RESQ16_OFFLINE_FIXTURE'];
  test(
    'recover queued SOS and two photos against Express after lost commit replies',
    () async {
      expect(fixture, matches(r'^/tmp/resq-faculty\.[A-Za-z0-9]+$'));
      final port = int.parse(Platform.environment['RESQ16_OFFLINE_PORT']!);
      final origin = 'http://127.0.0.1:$port';
      final accounts =
          jsonDecode(await File('$fixture/accounts.json').readAsString())
              as Map;
      final verify = ApiClient(baseUrl: '$origin/api');
      addTearDown(verify.dispose);
      expect((await verify.get('/api/ready'))['success'], isTrue);
      final session =
          (await verify.post(
                '/api/v1/auth/login',
                body: {
                  'email': 'citizen@resq-demo.invalid',
                  'password': accounts['citizen'],
                  'surface': 'citizen',
                },
              ))['data']
              as Map;
      final token = session['token'] as String;
      final user = (session['user'] as Map)['id'] as String;
      verify.setAuthToken(token);

      final temp = await Directory.systemTemp.createTemp('resq16-flutter-');
      addTearDown(() => temp.delete(recursive: true));
      sqfliteFfiInit();
      final vault = _FixtureVault();
      Future<ProtectedReportStore> openStore() => ProtectedReportStore.open(
        temp.path,
        origin,
        user,
        keyStore: vault,
        factory: databaseFactoryFfi,
      );

      final faults = _LoseFirstCommitReply();
      addTearDown(faults.close);
      final api = ApiClient(
        baseUrl: '$origin/api',
        initialToken: token,
        client: faults,
      );
      const sosPath = '/api/v1/emergencies';
      const groundPath = '/api/v1/ground-reports';
      final now = DateTime.now().toUtc();
      final sos = EmergencyReport(
        clientReportId: const Uuid().v4(),
        isQuickSos: true,
        type: EmergencyType.flood,
        severity: Severity.high,
        description: 'Synthetic offline SOS fixture',
        createdAt: now,
        updatedAt: now,
        syncState: SyncState.localOnly,
        incidentStatus: IncidentStatus.reported,
        verificationStatus: VerificationStatus.unverified,
      );
      final photos = [
        for (final name in ['task16.png', 'task16.jpg'])
          base64Encode(await File('$fixture/$name').readAsBytes()),
      ];
      final ground = {
        'clientSubmissionId': const Uuid().v4(),
        'type': 'FLOOD',
        'description': 'Synthetic two-photo recovery exercise',
        'imagesBase64': photos,
      };

      Future<List<dynamic>> own(String path) async =>
          (await verify.get(path))['data']['items'] as List;
      List<dynamic> matching(List<dynamic> items, Object? id) =>
          items.where((item) => item['clientSubmissionId'] == id).toList();

      final firstStore = await openStore();
      final first = RemoteEmergencyRepository(
        apiClient: api,
        localStore: firstStore,
        isOnline: false,
        requireAuthenticatedReceipt: true,
      );
      try {
        final local = await first.createReport(sos);
        expect(local.syncState, SyncState.pending);
        expect(local.incidentId, isNull);
        expect(await first.submitQueuedAction('GROUND', ground), isFalse);
        expect(faults.bodies, isEmpty);
        expect(matching(await own(sosPath), sos.clientReportId), isEmpty);
        expect(
          matching(await own(groundPath), ground['clientSubmissionId']),
          isEmpty,
        );
      } finally {
        first.dispose();
        await firstStore.db.close();
      }

      final store = await openStore();
      final resumed = RemoteEmergencyRepository(
        apiClient: api,
        localStore: store,
        requireAuthenticatedReceipt: true,
      );
      try {
        expect((await store.loadReports()).single.isQuickSos, isTrue);
        expect(await store.decode((await store.actions()).single), ground);
        // The backend commits both submissions. The transport then loses both replies.
        expect(await resumed.syncPendingReports(), isEmpty);
        expect(
          (await store.loadReports()).single.syncState,
          SyncState.retryRequired,
        );
        expect(await store.actions(), hasLength(1));
        final incident = matching(
          await own(sosPath),
          sos.clientReportId,
        ).single;
        final report = matching(
          await own(groundPath),
          ground['clientSubmissionId'],
        ).single;
        expect(incident['reportKind'], 'QUICK_SOS');
        expect(report['submittedPhotoCount'], 2);

        final synced = (await resumed.syncPendingReports()).single;
        expect(synced.incidentId, incident['id']);
        expect(synced.serverReceivedAt, incident['receivedAt']);
        expect(synced.syncState, SyncState.serverAcknowledged);
        expect(await store.actions(), isEmpty);

        expect(matching(await own(sosPath), sos.clientReportId), hasLength(1));
        expect(
          matching(await own(groundPath), ground['clientSubmissionId']),
          hasLength(1),
        );
        for (final path in [sosPath, groundPath]) {
          expect(faults.statuses[path], [201, 200]);
          expect(faults.bodies[path], hasLength(2));
          expect(faults.bodies[path]![0], faults.bodies[path]![1]);
        }

        final invalidId = const Uuid().v4();
        final invalid = await verify.postWithMetadata(
          groundPath,
          body: {
            ...ground,
            'clientSubmissionId': invalidId,
            'imagesBase64': [
              photos.first,
              base64Encode([1, 2, 3]),
            ],
          },
        );
        expect(invalid.statusCode, 400);
        expect(invalid.body?['data'], isNull);
        expect(matching(await own(groundPath), invalidId), isEmpty);

        final standard = EmergencyReport(
          clientReportId: const Uuid().v4(),
          type: EmergencyType.flood,
          severity: Severity.moderate,
          description: 'Synthetic standard emergency photo fixture',
          photo: EmergencyPhoto(base64: photos.first),
          createdAt: now,
          updatedAt: now,
        );
        final submitted = await resumed.createReport(standard);
        expect(submitted.syncState, SyncState.serverAcknowledged);
        expect(submitted.photo?.canRetry, isTrue);
        final photoPath = '$sosPath/${submitted.incidentId}/photo';
        expect(faults.statuses[photoPath], [201]);
        final savedPhoto = (await store.loadReports())
            .singleWhere(
              (report) => report.clientReportId == standard.clientReportId,
            )
            .photo;
        expect(savedPhoto?.base64, photos.first);
        final acknowledged = await resumed.createReport(submitted);
        expect(acknowledged.incidentId, submitted.incidentId);
        expect(acknowledged.photo?.received, isTrue);
        expect(acknowledged.photo?.base64, isNull);
        expect(faults.statuses[photoPath], [201, 200]);
        expect(faults.bodies[photoPath]![0], faults.bodies[photoPath]![1]);
        final persisted = matching(
          await own(sosPath),
          standard.clientReportId,
        ).single;
        expect(persisted['hasPhoto'], isTrue);
      } finally {
        resumed.dispose();
        await store.db.close();
      }
    },
    skip: fixture == null
        ? 'Requires a private seeded Task 16 loopback fixture.'
        : false,
  );
}

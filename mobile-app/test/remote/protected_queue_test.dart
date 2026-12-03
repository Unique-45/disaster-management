import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_emergency_repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:mobile_app/data/local/protected_report_store.dart';
import 'package:mobile_app/features/settings/citizen_credential_store.dart';
import 'package:mobile_app/core/errors/app_exception.dart';

class TestVault implements CitizenCredentialStore {
  String? value;
  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String v) async {
    value = v;
  }

  @override
  Future<void> delete() async {
    value = null;
  }
}

void main() {
  sqfliteFfiInit();
  test(
    'protected compensation draft survives reopening in its account only',
    () async {
      final directory = await Directory.systemTemp.createTemp('resq-draft-');
      addTearDown(() => directory.delete(recursive: true));
      final vault = TestVault();
      Future<ProtectedReportStore> open(
        String account,
        TestVault accountVault,
      ) => ProtectedReportStore.open(
        directory.path,
        'https://exercise.invalid',
        account,
        keyStore: accountVault,
        factory: databaseFactoryFfi,
      );
      const draft = {
        'requestId': 'fixture-request-id',
        'fields': {'applicantName': 'Sensitive fixture applicant'},
        'pending': {
          'requestId': 'fixture-request-id',
          'photo': 'fixture-photo',
        },
      };
      final original = await open('owner', vault);
      await original.saveCompensationDraft(draft);
      final row = (await original.db.query('items')).single;
      expect(
        utf8.decode(row['body'] as List<int>, allowMalformed: true),
        isNot(contains('Sensitive fixture applicant')),
      );
      expect(await original.actions(), isEmpty);
      await original.db.close();

      final other = await open('another-account', TestVault());
      expect(await other.compensationDraft(), isNull);
      await other.db.close();

      final reopened = await open('owner', vault);
      expect(await reopened.compensationDraft(), draft);
      await reopened.deleteCompensationDraft();
      expect(await reopened.compensationDraft(), isNull);
      await reopened.db.close();
    },
  );

  test(
    'ground receipt requires replay, timestamp and committed evidence identity',
    () {
      const id = '8ae28636-fee4-4c3a-982a-62b6b6bc16f6';
      const input = {
        'clientSubmissionId': id,
        'imagesBase64': ['photo'],
      };
      const valid = {
        'id': id,
        'clientSubmissionId': id,
        'duplicate': false,
        'committed': true,
        'evidenceComplete': true,
        'evidenceReportId': id,
        'evidenceRevision': 1,
        'photoCount': 1,
        'createdAt': '2026-12-02T00:00:00.000Z',
      };
      bool matches(Map<String, Object?> data) =>
          RemoteEmergencyRepository.groundReceiptMatches(
            ApiPostResponse(
              statusCode: 201,
              headerRequestId: 'receipt',
              body: {'success': true, 'data': data},
            ),
            input,
          );
      expect(matches(valid), isTrue);
      for (final change in [
        {'duplicate': null},
        {'duplicate': true},
        {'createdAt': '2026-02-30T00:00:00Z'},
        {'createdAt': null},
        {'evidenceReportId': 'unrelated-report'},
        {'evidenceRevision': 0},
        {'photoCount': 1.0},
        {'photoCount': 0},
      ]) {
        expect(
          matches({...valid, ...change}),
          isFalse,
          reason: change.toString(),
        );
      }
    },
  );

  test(
    'persisted ground retry waits after restart and requires a correlated commit receipt',
    () async {
      final directory = await Directory.systemTemp.createTemp('resq-sync-');
      addTearDown(() => directory.delete(recursive: true));
      final vault = TestVault();
      Future<ProtectedReportStore> open() => ProtectedReportStore.open(
        directory.path,
        'https://exercise.invalid',
        'citizen',
        keyStore: vault,
        factory: databaseFactoryFfi,
      );
      var posts = 0;
      const id = '8ae28636-fee4-4c3a-982a-62b6b6bc16f6';
      final body = {
        'clientSubmissionId': id,
        'imagesBase64': [
          base64Encode([1, 2, 3]),
          base64Encode([4, 5, 6]),
        ],
      };
      final api = ApiClient(
        baseUrl: 'https://exercise.invalid/api',
        initialToken: 'exercise-session',
        client: MockClient((request) async {
          expect(request.url.path, '/api/v1/ground-reports');
          expect(jsonDecode(request.body), body);
          posts++;
          if (posts == 1) return http.Response('{}', 503);
          return http.Response(
            jsonEncode({
              'success': true,
              'requestId': 'exercise-receipt',
              'data': {
                'committed': true,
                'evidenceComplete': posts == 3,
                'photoCount': posts == 3 ? 2 : 1,
                'id': id,
                'evidenceReportId': id,
                'evidenceRevision': 1,
                'duplicate': true,
                'createdAt': '2026-12-02T00:00:00.000Z',
                'clientSubmissionId': id,
              },
            }),
            200,
          );
        }),
      );
      addTearDown(api.dispose);
      var store = await open();
      RemoteEmergencyRepository repository() => RemoteEmergencyRepository(
        apiClient: api,
        localStore: store,
        requireAuthenticatedReceipt: true,
      );
      final first = repository();
      expect(await first.submitQueuedAction('GROUND', body), false);
      final attempt = (await store.actions()).single;
      expect(attempt['tries'], 1);
      expect(
        attempt['nextAt'] as int,
        greaterThan(DateTime.now().millisecondsSinceEpoch),
      );
      first.dispose();
      await store.db.close();
      store = await open();
      final resumed = repository();
      await resumed.syncPendingReports(automatic: true);
      expect(posts, 1);
      await resumed.syncPendingReports();
      expect((await store.actions()).single['tries'], 2);
      await resumed.syncPendingReports();
      expect(await store.actions(), isEmpty);
      expect(posts, 3);
      resumed.dispose();
      await store.db.close();
    },
  );
  test(
    'an indexed validation rejection survives restart and can be corrected under the original ID',
    () async {
      final dir = await Directory.systemTemp.createTemp('resq-correction-');
      addTearDown(() => dir.delete(recursive: true));
      final vault = TestVault();
      Future<ProtectedReportStore> open() => ProtectedReportStore.open(
        dir.path,
        'https://fixture.invalid',
        'citizen',
        keyStore: vault,
        factory: databaseFactoryFfi,
      );
      const id = 'c8a0547b-c68d-436f-b057-e1ed2f02a296';
      final original = {
        'clientSubmissionId': id,
        'description': 'Blocked lower footpath',
        'imagesBase64': ['AA==', 'AQ=='],
      };
      final corrected = {
        ...original,
        'imagesBase64': ['AA=='],
      };
      var posts = 0;
      final api = ApiClient(
        baseUrl: 'https://fixture.invalid/api',
        initialToken: 'fixture',
        client: MockClient((request) async {
          posts++;
          if (posts == 1) {
            expect(jsonDecode(request.body), original);
            return http.Response(
              jsonEncode({
                'error': {
                  'details': [
                    {'field': 'imagesBase64.1'},
                  ],
                },
              }),
              400,
            );
          }
          expect(jsonDecode(request.body), corrected);
          return http.Response(
            jsonEncode({
              'requestId': 'receipt',
              'success': true,
              'data': {
                'committed': true,
                'evidenceComplete': true,
                'photoCount': 1,
                'clientSubmissionId': id,
                'id': id,
                'evidenceReportId': id,
                'evidenceRevision': 1,
                'duplicate': false,
                'createdAt': '2026-12-02T00:00:00.000Z',
              },
            }),
            201,
          );
        }),
      );
      addTearDown(api.dispose);
      var store = await open();
      RemoteEmergencyRepository repository() => RemoteEmergencyRepository(
        apiClient: api,
        localStore: store,
        requireAuthenticatedReceipt: true,
      );
      final first = repository();
      expect(await first.submitQueuedAction('GROUND', original), false);
      first.dispose();
      await store.db.close();
      store = await open();
      final resumed = repository();
      await resumed.syncPendingReports(automatic: true);
      final row = (await store.actions()).single;
      expect(row['state'], 'REVIEW_REQUIRED');
      expect(row['failedPhoto'], 2);
      expect(await store.decode(row), original);
      await store.correctGround(original, corrected);
      await expectLater(
        store.correctGround(original, corrected),
        throwsA(isA<StorageException>()),
      );
      await resumed.syncPendingReports();
      expect(posts, 2);
      expect(await store.actions(), isEmpty);
      resumed.dispose();
      await store.db.close();
    },
  );
  test(
    'OD-04 and FR-OFF-04/08/09/11/12 preserve encrypted actions, attachments and SOS through reopen and quota failure',
    () async {
      final dir = await Directory.systemTemp.createTemp('resq-queue-');
      addTearDown(() => dir.delete(recursive: true));
      final vault = TestVault();
      Future<ProtectedReportStore> open() => ProtectedReportStore.open(
        dir.path,
        'https://exercise.invalid',
        'citizen',
        keyStore: vault,
        factory: databaseFactoryFfi,
      );
      final legacy = File('${dir.path}/reports-citizen.json');
      await legacy.writeAsString(
        jsonEncode([
          {
            'client_report_id': 'sos-one',
            'description': 'synthetic-private-SOS',
            'is_quick_sos': true,
            'sync_state': 'PENDING',
            'created_at': '2026-12-01T00:00:00Z',
            'updated_at': '2026-12-01T00:00:00Z',
          },
        ]),
      );
      var store = await open();
      expect(await legacy.exists(), false);
      final ground = {
        'clientSubmissionId': 'ground-one',
        'imageBase64': 'exercise-attachment',
        'observedAt': '2026-12-01T00:00:00Z',
      };
      await store.enqueue('GROUND', ground);
      await store.enqueue('GROUND', ground);
      await expectLater(
        store.enqueue('GROUND', {...ground, 'imageBase64': 'changed'}),
        throwsA(isA<StorageException>()),
      );
      await store.cacheInbox([
        {'id': 'notice-one', 'state': 'READ'},
      ]);
      await store.db.close();
      store = await open();
      expect((await store.loadReports()).single.clientReportId, 'sos-one');
      final row = (await store.actions()).single;
      expect(
        utf8.decode(row['body'] as List<int>, allowMalformed: true),
        isNot(contains('exercise-attachment')),
      );
      expect(await store.decode(row), ground);
      expect((await store.cachedInbox()).single['state'], 'READ');
      for (var i = 0; i < 88; i++) {
        await store.enqueue('ASSISTANCE', {'clientSubmissionId': 'offer-$i'});
      }
      await expectLater(
        store.enqueue('GROUND', {'clientSubmissionId': 'overflow'}),
        throwsA(isA<StorageException>()),
      );
      expect((await store.loadReports()).single.isQuickSos, true);
      await store.db.close();
      vault.value = null;
      await expectLater(open(), throwsA(isA<StorageException>()));
    },
  );
}

import 'dart:async' as async;
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:mobile_app/core/errors/app_exception.dart';
import 'package:mobile_app/data/local/local_report_store.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_alert_repository.dart';
import 'package:mobile_app/data/remote/remote_emergency_repository.dart';
import 'package:mobile_app/data/remote/remote_route_repository.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/models/route_result.dart';
import 'package:mobile_app/models/sync_state.dart';

void main() {
  const submissionId = '550e8400-e29b-41d4-a716-446655440000';
  const serverId = '550e8400-e29b-41d4-a716-446655440001';
  const serverTime = '2026-11-01T01:50:00.000Z';
  const requestId = 'test-report-request';
  const privateMarker = 'synthetic-private-response-content';

  Map<String, dynamic> receiptData({required bool duplicate}) => {
        'reportId': serverId,
        'incident_id': serverId,
        'status': 'RECEIVED',
        'receivedAt': serverTime,
        'duplicate': duplicate,
      };

  http.Response validReceipt({required bool duplicate}) => http.Response(
        jsonEncode({
          'success': true,
          'data': receiptData(duplicate: duplicate),
          'requestId': requestId,
        }),
        duplicate ? 200 : 201,
        headers: {'x-request-id': requestId},
      );

  EmergencyReport newReport() => EmergencyReport(
        clientReportId: submissionId,
        type: EmergencyType.flood,
        severity: Severity.high,
        description: 'Water entering ground floor',
        createdAt: DateTime.utc(2026, 11, 1),
        updatedAt: DateTime.utc(2026, 11, 1),
      );

  group('ApiClient Tests', () {
    test('Retains report correlation metadata only when the source supplies it', () async {
      final responses = [
        validReceipt(duplicate: false),
        http.Response('{"requestId":"$requestId"}', 409),
        http.Response('', 201, headers: {'x-request-id': requestId}),
        http.Response('{}', 200),
        http.Response('{"requestId":"different"}', 200,
            headers: {'x-request-id': requestId}),
      ].iterator;
      final apiClient = ApiClient(
        baseUrl: 'http://mock.example/api',
        client: MockClient((_) async {
          expect(responses.moveNext(), isTrue);
          return responses.current;
        }),
      );

      final success = await apiClient.postWithMetadata('/api/emergencies');
      expect(success.statusCode, 201);
      expect(success.headerRequestId, requestId);
      expect(success.bodyRequestId, requestId);
      expect(success.requestId, requestId);

      final error = await apiClient.postWithMetadata('/api/emergencies');
      expect(error.statusCode, 409);
      expect(error.requestId, requestId);

      final headerOnly = await apiClient.postWithMetadata('/api/emergencies');
      expect(headerOnly.body, isNull);
      expect(headerOnly.requestId, requestId);

      final noId = await apiClient.postWithMetadata('/api/emergencies');
      expect(noId.requestId, isNull);

      final mismatch = await apiClient.postWithMetadata('/api/emergencies');
      expect(mismatch.headerRequestId, requestId);
      expect(mismatch.bodyRequestId, 'different');
      expect(mismatch.hasConsistentRequestId, isFalse);
      expect(mismatch.requestId, isNull);
    });

    test('Cleans base URL and path avoiding duplicate /api prefixes', () async {
      late Uri capturedUri;
      final mockClient = MockClient((request) async {
        capturedUri = request.url;
        return http.Response(jsonEncode({'success': true, 'data': {}}), 200);
      });

      final apiClient = ApiClient(
        baseUrl: 'http://192.168.0.101:3000/api',
        client: mockClient,
      );

      await apiClient.get('/api/emergencies');
      expect(capturedUri.toString(), 'http://192.168.0.101:3000/api/emergencies');
    });

    test('Injects Authorization Bearer header when token is set', () async {
      late Map<String, String> capturedHeaders;
      final mockClient = MockClient((request) async {
        capturedHeaders = request.headers;
        return http.Response(jsonEncode({'success': true, 'data': {}}), 200);
      });

      final apiClient = ApiClient(
        baseUrl: 'http://192.168.0.101:3000/api',
        client: mockClient,
        initialToken: 'test-jwt-token-xyz',
      );

      await apiClient.get('/api/emergencies');
      expect(capturedHeaders['Authorization'], 'Bearer test-jwt-token-xyz');
    });

    test('Throws ValidationException with field errors on HTTP 400', () async {
      final mockClient = MockClient((request) async {
        return http.Response(
          jsonEncode({
            'success': false,
            'error': {
              'code': 'VALIDATION_ERROR',
              'message': 'Validation failed',
              'details': [
                {'field': 'description', 'message': 'Description is required'},
                {'field': 'latitude', 'message': 'Latitude out of bounds'}
              ]
            }
          }),
          400,
        );
      });

      final apiClient = ApiClient(
        baseUrl: 'http://192.168.0.101:3000/api',
        client: mockClient,
      );

      expect(
        () => apiClient.post('/api/emergencies', body: {}),
        throwsA(isA<ValidationException>().having(
          (e) => e.fieldErrors['description'],
          'description error',
          contains('Description is required'),
        )),
      );
    });

    test('Throws ServerException on HTTP 500 error', () async {
      final mockClient = MockClient((request) async {
        return http.Response(
          jsonEncode({
            'success': false,
            'error': {'code': 'INTERNAL_SERVER_ERROR', 'message': 'Database failure'}
          }),
          500,
        );
      });

      final apiClient = ApiClient(
        baseUrl: 'http://192.168.0.101:3000/api',
        client: mockClient,
      );

      expect(
        () => apiClient.get('/api/emergencies'),
        throwsA(isA<ServerException>().having(
          (e) => e.statusCode,
          'status code',
          500,
        )),
      );
    });
  });

  group('RemoteEmergencyRepository Integration Tests', () {
    for (final duplicate in [false, true]) {
      test('preserves the server receipt for HTTP ${duplicate ? 200 : 201}', () async {
        final store = InMemoryReportStore();
        final repo = RemoteEmergencyRepository(
          apiClient: ApiClient(
            baseUrl: 'http://mock.example/api',
            client: MockClient((_) async => validReceipt(duplicate: duplicate)),
          ),
          localStore: store,
        );

        final result = await repo.createReport(newReport());

        expect(result.syncState, SyncState.serverAcknowledged);
        expect(result.incidentStatus, IncidentStatus.reported);
        expect(result.incidentId, serverId);
        expect(result.serverReceivedAt, serverTime);
        expect(result.clientReportId, submissionId);
        expect((await store.loadReports()).single.toJson(), result.toJson());
      });
    }

    for (final statusCode in [200, 201]) {
      final data = receiptData(duplicate: statusCode == 200);
      final malformedBodies = <String, String>{
        'empty body': '',
        'empty JSON object': '{}',
        'invalid JSON': '{$privateMarker',
        'missing success flag': jsonEncode({'data': data}),
        'missing data': jsonEncode({'success': true}),
        'error envelope': jsonEncode({'success': false, 'data': data}),
        for (final field in data.keys)
          'missing $field': jsonEncode({
            'success': true,
            'data': {...data}..remove(field),
          }),
        'mismatched identifiers': jsonEncode({
          'success': true,
          'data': {...data, 'incident_id': submissionId},
        }),
        'invalid UUIDs': jsonEncode({
          'success': true,
          'data': {...data, 'reportId': 'invalid', 'incident_id': 'invalid'},
        }),
        'unsupported status': jsonEncode({
          'success': true,
          'data': {...data, 'status': 'UNSUPPORTED'},
        }),
        for (final value in ['yesterday', '2026-02-30T01:50:00.000Z'])
          'invalid timestamp $value': jsonEncode({
            'success': true,
            'data': {...data, 'receivedAt': value},
          }),
        for (final value in ['false', 0, null])
          'non-boolean duplicate ($value)': jsonEncode({
            'success': true,
            'data': {...data, 'duplicate': value},
          }),
        'wrong HTTP status and duplicate pairing': jsonEncode({
          'success': true,
          'data': {...data, 'duplicate': statusCode == 201},
        }),
        'conflicting request IDs': jsonEncode({
          'success': true,
          'data': data,
          'requestId': 'different-request-id',
        }),
      };

      for (final entry in malformedBodies.entries) {
        test('HTTP $statusCode with ${entry.key} stays pending and reuses the key', () async {
          final requests = <String>[];
          final store = InMemoryReportStore();
          final repo = RemoteEmergencyRepository(
            apiClient: ApiClient(
              baseUrl: 'http://mock.example/api',
              client: MockClient((request) async {
                requests.add(request.body);
                return requests.length == 1
                    ? http.Response(entry.value, statusCode,
                        headers: {'x-request-id': requestId})
                    : validReceipt(duplicate: true);
              }),
            ),
            localStore: store,
          );

          final result = await repo.createReport(newReport());
          expect(result.syncState, SyncState.pending);
          expect(result.incidentId, isNull);
          expect(result.serverReceivedAt, isNull);
          expect(result.clientReportId, submissionId);
          expect(result.lastErrorCode, 'INVALID_REPORT_RECEIPT');
          expect((await store.loadReports()).single.toJson(), result.toJson());

          await repo.retrySyncReport(submissionId);

          expect(requests, hasLength(2));
          expect(requests[1], requests[0]);
          expect(jsonDecode(requests[1])['clientSubmissionId'], submissionId);
          final recovered = (await store.loadReports()).single;
          expect(recovered.syncState, SyncState.serverAcknowledged);
          expect(recovered.incidentId, serverId);
          expect(recovered.serverReceivedAt, serverTime);
        });
      }
    }

    for (final entry in {
      400: 'VALIDATION_ERROR',
      409: 'CONFLICT',
      500: 'INTERNAL_SERVER_ERROR',
    }.entries) {
      test('HTTP ${entry.key} keeps the report and only persists the error code', () async {
        final rejected = entry.key != 500;
        final requests = <String>[];
        final store = InMemoryReportStore();
        final repo = RemoteEmergencyRepository(
          apiClient: ApiClient(
            baseUrl: 'http://mock.example/api',
            client: MockClient((request) async {
              requests.add(request.body);
              return http.Response(
                jsonEncode({
                  'success': false,
                  'error': {
                    'code': entry.value,
                    'message': privateMarker,
                    'details': [{'field': 'description', 'message': privateMarker}],
                  },
                  'requestId': requestId,
                }),
                entry.key,
                headers: {'x-request-id': requestId},
              );
            }),
          ),
          localStore: store,
        );

        final result = await repo.createReport(newReport());

        expect(result.syncState,
            rejected ? SyncState.failedPermanently : SyncState.pending);
        expect(result.incidentId, isNull);
        expect(result.serverReceivedAt, isNull);
        expect(result.clientReportId, submissionId);
        expect(result.lastErrorCode, entry.value);
        final saved = (await store.loadReports()).single;
        expect(saved.toJson(), result.toJson());
        expect(jsonEncode(saved.toJson()), isNot(contains(privateMarker)));

        expect(await repo.syncPendingReports(), isEmpty);
        expect(requests, hasLength(rejected ? 1 : 2));
        await repo.retrySyncReport(submissionId);
        expect(requests, hasLength(rejected ? 1 : 3));
        if (rejected) {
          // A stale copy of the original report cannot bypass the stored decision.
          final repeated = await repo.createReport(newReport());
          expect(repeated.toJson(), result.toJson());
          expect(requests, hasLength(1));
          expect(repo.currentPendingSyncCount, 0);

          final reloaded = EmergencyReport.fromJson(saved.toJson());
          expect(reloaded.syncState, SyncState.failedPermanently);
          expect(reloaded.lastErrorCode, entry.value);
        } else {
          expect(requests, everyElement(requests.first));
          expect(repo.currentPendingSyncCount, 1);
        }
        expect((await store.loadReports()).single.clientReportId, submissionId);
      });
    }

    for (final (status, code) in <(int, String?)>[
      (400, null),
      (400, 'CONFLICT'),
      (409, 'VALIDATION_ERROR'),
      (500, 'VALIDATION_ERROR'),
    ]) {
      test('HTTP $status with code $code stays eligible for retry', () async {
        final requests = <String>[];
        final repo = RemoteEmergencyRepository(
          apiClient: ApiClient(
            baseUrl: 'http://mock.example/api',
            client: MockClient((request) async {
              requests.add(request.body);
              return http.Response(jsonEncode({
                'success': false,
                'error': {'code': ?code},
              }), status);
            }),
          ),
        );

        final result = await repo.createReport(newReport());
        expect(result.syncState, SyncState.pending);
        await repo.retrySyncReport(submissionId);
        expect(requests, [requests.first, requests.first]);
        expect(repo.currentPendingSyncCount, 1);
      });
    }

    test('A historical pending rejection code does not prevent a fresh retry', () async {
      final historical = newReport().copyWith(
        syncState: SyncState.pending,
        lastErrorCode: 'VALIDATION_ERROR',
      );
      final store = InMemoryReportStore([historical]);
      final requests = <String>[];
      final repo = RemoteEmergencyRepository(
        localStore: store,
        apiClient: ApiClient(
          baseUrl: 'http://mock.example/api',
          client: MockClient((request) async {
            requests.add(request.body);
            return validReceipt(duplicate: true);
          }),
        ),
      );

      expect((await repo.getMyReports()).single.syncState, SyncState.pending);
      expect(requests, isEmpty);
      final synced = await repo.syncPendingReports();
      expect(jsonDecode(requests.single)['clientSubmissionId'], submissionId);
      expect(synced.single.syncState, SyncState.serverAcknowledged);
    });

    test('timeout after mock commit recovers the original receipt on retry', () async {
      final committed = <String, String>{};
      final store = InMemoryReportStore();
      final repo = RemoteEmergencyRepository(
        apiClient: ApiClient(
          baseUrl: 'http://mock.example/api',
          client: MockClient((request) async {
            final key = jsonDecode(request.body)['clientSubmissionId'] as String;
            expect(key, submissionId);
            if (!committed.containsKey(key)) {
              committed[key] = request.body;
              throw async.TimeoutException('Mock response lost after commit');
            }
            expect(request.body, committed[key]);
            return validReceipt(duplicate: true);
          }),
        ),
        localStore: store,
      );

      final unconfirmed = await repo.createReport(newReport());
      expect(committed.keys, [submissionId]);
      expect(unconfirmed.syncState, SyncState.pending);
      expect(unconfirmed.incidentId, isNull);
      expect(unconfirmed.serverReceivedAt, isNull);
      expect(unconfirmed.clientReportId, submissionId);
      expect((await store.loadReports()).single.syncState, SyncState.pending);

      await repo.retrySyncReport(submissionId);

      final recovered = (await store.loadReports()).single;
      expect(committed, hasLength(1));
      expect(recovered.clientReportId, submissionId);
      expect(recovered.syncState, SyncState.serverAcknowledged);
      expect(recovered.incidentId, serverId);
      expect(recovered.serverReceivedAt, serverTime);
      expect(repo.currentPendingSyncCount, 0);
    });

    test('committed retry retains the current assigned state without resubmitting', () async {
      final store = InMemoryReportStore();
      var posts = 0;
      final repo = RemoteEmergencyRepository(
        localStore: store,
        apiClient: ApiClient(
          baseUrl: 'http://mock.example/api',
          client: MockClient((request) async {
            posts++;
            return http.Response(
              jsonEncode({
                'success': true,
                'requestId': requestId,
                'data': {...receiptData(duplicate: true), 'status': 'ASSIGNED'},
              }),
              200,
              headers: {'x-request-id': requestId},
            );
          }),
        ),
      );
      final result = await repo.createReport(newReport());
      expect(result.incidentStatus, IncidentStatus.assigned);
      expect(result.syncState, SyncState.serverAcknowledged);
      await repo.retrySyncReport(submissionId);
      expect(posts, 1);
      expect((await store.loadReports()).single.incidentStatus, IncidentStatus.assigned);
    });

    test('createReport successfully posts to backend and marks serverAcknowledged', () async {
      final mockClient = MockClient((request) async {
        expect(request.method, 'POST');
        expect(request.url.path, '/api/emergencies');

        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['incidentType'], 'FLOOD');
        expect(body['severity'], 'HIGH');
        expect(body['description'], 'Water entering ground floor');
        expect(body['latitude'], 28.6139);
        expect(body['longitude'], 77.2090);

        return http.Response(
          jsonEncode({
            'success': true,
            'data': {
              'reportId': '550e8400-e29b-41d4-a716-446655440000',
              'incident_id': '550e8400-e29b-41d4-a716-446655440000',
              'status': 'RECEIVED',
              'receivedAt': '2026-11-01T01:50:00.000Z',
              'duplicate': false,
            },
            'requestId': 'req-test-123'
          }),
          201,
        );
      });

      final apiClient = ApiClient(baseUrl: 'http://192.168.0.101:3000/api', client: mockClient);
      final repo = RemoteEmergencyRepository(apiClient: apiClient);

      final report = EmergencyReport(
        clientReportId: '550e8400-e29b-41d4-a716-446655440000',
        type: EmergencyType.flood,
        severity: Severity.high,
        description: 'Water entering ground floor',
        location: LocationSnapshot(
          latitude: 28.6139,
          longitude: 77.2090,
          capturedAt: DateTime.parse('2026-11-01T01:49:50.000Z'),
        ),
        createdAt: DateTime.parse('2026-11-01T01:49:50.000Z'),
        updatedAt: DateTime.parse('2026-11-01T01:49:50.000Z'),
      );

      final result = await repo.createReport(report);

      expect(result.syncState, SyncState.serverAcknowledged);
      expect(result.incidentId, '550e8400-e29b-41d4-a716-446655440000');
      expect(result.verificationStatus, VerificationStatus.unverified);
      expect(repo.currentPendingSyncCount, 0);
    });

    test('createReport falls back to local pending queue on network failure', () async {
      final requests = <String>[];
      final mockClient = MockClient((request) async {
        requests.add(request.body);
        throw http.ClientException('Connection refused');
      });

      final apiClient = ApiClient(baseUrl: 'http://192.168.0.101:3000/api', client: mockClient);
      final repo = RemoteEmergencyRepository(apiClient: apiClient);

      final report = EmergencyReport(
        clientReportId: 'client-offline-uuid-999',
        type: EmergencyType.fire,
        severity: Severity.critical,
        description: 'Building fire on 3rd floor',
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );

      final result = await repo.createReport(report);

      expect(result.syncState, SyncState.pending);
      expect(repo.currentPendingSyncCount, 1);

      final myReports = await repo.getMyReports();
      expect(myReports.length, 1);
      expect(myReports.first.clientReportId, 'client-offline-uuid-999');
      await repo.retrySyncReport(report.clientReportId);
      expect(requests, [requests.first, requests.first]);
      expect((await repo.getMyReports()).single.syncState, SyncState.pending);
    });

    test('getNearbyIncidents parses incident listing from backend', () async {
      final mockClient = MockClient((request) async {
        return http.Response(
          jsonEncode({
            'success': true,
            'data': {
              'items': [
                {
                  'id': 'incident-uuid-001',
                  'clientSubmissionId': 'sub-001',
                  'incidentType': 'ROAD_BLOCKAGE',
                  'description': 'Tree fallen blocking road',
                  'latitude': 28.6200,
                  'longitude': 77.2100,
                  'severity': 'MEDIUM',
                  'status': 'RECEIVED',
                  'verificationStatus': 'UNVERIFIED',
                  'createdAt': '2026-11-01T01:00:00.000Z',
                  'receivedAt': '2026-11-01T01:00:05.000Z'
                }
              ],
              'nextCursor': null
            }
          }),
          200,
        );
      });

      final apiClient = ApiClient(baseUrl: 'http://192.168.0.101:3000/api', client: mockClient);
      final repo = RemoteEmergencyRepository(apiClient: apiClient);

      final incidents = await repo.getNearbyIncidents();
      expect(incidents.length, 1);
      expect(incidents.first.type, EmergencyType.roadBlockage);
      expect(incidents.first.severity, Severity.moderate);
      expect(incidents.first.incidentId, 'incident-uuid-001');
    });
  });

  group('RemoteAlertRepository Tests', () {
    test('an outage and an invalid alert envelope fail rather than return an empty list', () async {
      var status = 503;
      final api = ApiClient(baseUrl: 'http://test.invalid', client: MockClient((_) async {
        return http.Response(status == 503 ? 'Service not available' : '{"success":true,"data":{}}', status);
      }));
      final repository = RemoteAlertRepository(apiClient: api);
      await expectLater(repository.getAlerts(), throwsA(isA<ServerException>().having(
        (failure) => failure.statusCode, 'statusCode', 503,
      )));
      status = 200;
      await expectLater(repository.getAlerts(), throwsFormatException);
    });

    test('an explicitly synthetic alert never receives an authority source label', () async {
      final api = ApiClient(baseUrl: 'http://test.invalid', client: MockClient((_) async {
        return http.Response(jsonEncode({
          'success': true,
          'data': {
            'sourceKind': 'DEMO',
            'feedState': 'CACHED',
            'total': 1,
            'items': [{
              'id': 'demo-test', 'source': 'Government Weather Office',
              'alertType': 'FLOOD', 'severity': 'HIGH', 'status': 'ACTIVE',
              'issuedAt': '2026-12-01T00:00:00Z', 'retrievedAt': '2026-12-01T00:00:00Z',
            }],
          }
        }), 200);
      }));
      final alert = (await RemoteAlertRepository(apiClient: api).getAlerts()).single;
      expect(alert.sourceType.isOfficial, false);
      expect(alert.sourceType.label, 'Demo data');
      expect(alert.sourceName, 'Simulated feed');
      expect(alert.cachedFeed, true);
      expect(alert.evaluatedFreshness, FreshnessState.cached);
    });

    test('getAlerts parses backend weather alerts correctly', () async {
      final mockClient = MockClient((request) async {
        expect(request.url.path, '/api/weather-alerts');
        return http.Response(
          jsonEncode({
            'success': true,
            'data': {
              'items': [
                {
                  'id': 'alert-uuid-1',
                  'source': 'IMD',
                  'sourceAlertId': 'imd-cyc-01',
                  'alertType': 'CYCLONE',
                  'severity': 'CRITICAL',
                  'issuedAt': '2026-11-01T00:00:00.000Z',
                  'expiresAt': '2026-11-01T12:00:00.000Z',
                  'coverage': 'Coastal Sector',
                  'status': 'ACTIVE'
                }
              ],
              'total': 1,
              'freshnessState': 'ACTIVE'
            }
          }),
          200,
        );
      });

      final apiClient = ApiClient(baseUrl: 'http://192.168.0.101:3000/api', client: mockClient);
      final repo = RemoteAlertRepository(apiClient: apiClient);

      final alerts = await repo.getAlerts();
      expect(alerts.length, 1);
      expect(alerts.first.severity, Severity.critical);
      expect(alerts.first.sourceName, 'IMD');
      expect(alerts.first.title, contains('CYCLONE'));
    });
  });

  group('RemoteRouteRepository Tests', () {
    test('getRoute formats request and parses GeoJSON coordinates', () async {
      final mockClient = MockClient((request) async {
        expect(request.method, 'POST');
        expect(request.url.path, '/api/routes');

        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['start']['latitude'], 28.6139);
        expect(body['destination']['longitude'], 77.2150);

        return http.Response(
          jsonEncode({
            'success': true,
            'data': {
              'status': 'ROUTE_FOUND',
              // GeoJSON convention: [longitude, latitude]
              'coordinates': [
                [77.2090, 28.6139],
                [77.2120, 28.6145],
                [77.2150, 28.6200]
              ],
              'distanceMeters': 1650,
              'algorithm': 'A_STAR',
              'calculatedAt': '2026-10-31T12:00:00Z',
              'warnings': ['Road closure avoided']
            },
            'requestId': 'route-req-777'
          }),
          200,
        );
      });

      final apiClient = ApiClient(baseUrl: 'http://192.168.0.101:3000/api', client: mockClient);
      final repo = RemoteRouteRepository(apiClient: apiClient);

      final result = await repo.getRoute(
        originLat: 28.6139,
        originLng: 77.2090,
        destLat: 28.6200,
        destLng: 77.2150,
      );

      expect(result.status, RouteStatus.routeFound);
      expect(result.distanceMeters, 1650);
      expect(result.estimatedDurationSeconds, 0);
      expect(result.geometry.length, 3);
      // Verify geometry was converted from GeoJSON [lng, lat] to RoutePoint(lat, lng)
      expect(result.geometry.first.latitude, 28.6139);
      expect(result.geometry.first.longitude, 77.2090);
      expect(result.geometry.last.latitude, 28.6200);
      expect(result.geometry.last.longitude, 77.2150);
      expect(result.blockedEdgesExcluded, false);
    });

    test('uses a correlated provider ETA and withholds an expired route', () async {
      final now = DateTime.now().toUtc();
      Map<String, dynamic> data(DateTime deadline) => {
        'status': 'ROUTE_FOUND',
        'coordinates': [[77.20, 28.60], [77.21, 28.61]],
        'distanceMeters': 1800,
        'algorithm': 'A_STAR',
        'calculatedAt': now.toIso8601String(),
        'estimatedDurationSeconds': 420,
        'provenance': {
          'graphSha256': List.filled(64, 'a').join(),
          'closureSnapshotId': 'exercise-closure-revision',
          'validUntil': deadline.toIso8601String(),
        },
      };
      var deadline = now.add(const Duration(minutes: 1));
      final api = ApiClient(baseUrl: 'http://test.invalid/api', client: MockClient(
        (_) async => http.Response(jsonEncode({
          'success': true, 'requestId': 'provider-receipt', 'data': data(deadline),
        }), 200),
      ));
      final repo = RemoteRouteRepository(apiClient: api);
      Future<RouteResult> read() => repo.getRoute(
        originLat: 28.60, originLng: 77.20, destLat: 28.61, destLng: 77.21,
      );
      final fresh = await read();
      expect(fresh.estimatedDurationSeconds, 420);
      expect(fresh.validUntil, deadline);
      expect(fresh.dataFreshness, FreshnessState.current);
      deadline = now.subtract(const Duration(seconds: 1));
      final stale = await read();
      expect(stale.status, RouteStatus.staleData);
      expect(stale.estimatedDurationSeconds, 0);
      expect(stale.geometry, isEmpty);
    });

    test('routing outage has no route geometry or fabricated distance', () async {
      final api = ApiClient(baseUrl: 'http://test.invalid/api', client: MockClient(
        (_) async => http.Response('{"success":false}', 503),
      ));
      final result = await RemoteRouteRepository(apiClient: api).getRoute(
        originLat: 19.07, originLng: 72.87, destLat: 19.09, destLng: 72.9,
      );
      expect(result.status, RouteStatus.serviceUnavailable);
      expect(result.geometry, isEmpty);
      expect(result.distanceMeters, 0);
    });
  });
}

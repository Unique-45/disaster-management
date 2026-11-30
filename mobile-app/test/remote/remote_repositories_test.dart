import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:mobile_app/core/errors/app_exception.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_alert_repository.dart';
import 'package:mobile_app/data/remote/remote_emergency_repository.dart';
import 'package:mobile_app/data/remote/remote_route_repository.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/models/route_result.dart';
import 'package:mobile_app/models/sync_state.dart';

void main() {
  group('ApiClient Tests', () {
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
      final mockClient = MockClient((request) async {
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
        expect(body['origin']['latitude'], 28.6139);
        expect(body['destination']['longitude'], 77.2150);

        return http.Response(
          jsonEncode({
            'success': true,
            'data': {
              'status': 'ROUTE_FOUND',
              // GeoJSON convention: [longitude, latitude]
              'route': [
                [77.2090, 28.6139],
                [77.2120, 28.6145],
                [77.2150, 28.6200]
              ],
              'distance': 1650,
              'duration': 480,
              'blockedSegmentsExcluded': 1,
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
      expect(result.estimatedDurationSeconds, 480);
      expect(result.geometry.length, 3);
      // Verify geometry was converted from GeoJSON [lng, lat] to RoutePoint(lat, lng)
      expect(result.geometry.first.latitude, 28.6139);
      expect(result.geometry.first.longitude, 77.2090);
      expect(result.geometry.last.latitude, 28.6200);
      expect(result.geometry.last.longitude, 77.2150);
      expect(result.blockedEdgesExcluded, true);
    });
  });
}

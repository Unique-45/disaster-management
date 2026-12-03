import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_emergency_repository.dart';
import 'package:mobile_app/features/report_emergency/report_emergency_controller.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/sync_state.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:mobile_app/services/photo_service.dart';

void main() {
  final fixture = Platform.environment['RESQ_REPORTING_FIXTURE'];
  test(
    'connected Citizen submission and fresh report history without local storage',
    () async {
      expect(fixture, matches(r'^/tmp/resq-faculty\.[A-Za-z0-9]+$'));
      final accounts =
          jsonDecode(await File('$fixture/accounts.json').readAsString())
              as Map<String, dynamic>;
      final api = ApiClient(baseUrl: 'http://127.0.0.1:3030/api');
      addTearDown(api.dispose);
      final login = await api.post(
        '/api/v1/auth/login',
        body: {
          'email': 'helper@resq-demo.invalid',
          'password': accounts['helper'],
          'surface': 'citizen',
        },
      );
      api.setAuthToken((login['data'] as Map)['token'] as String);
      addTearDown(() => api.post('/api/v1/auth/logout'));

      final repo = RemoteEmergencyRepository(
        apiClient: api,
        requireAuthenticatedReceipt: true,
      );
      addTearDown(repo.dispose);
      final form = ReportEmergencyController(
        emergencyRepository: repo,
        locationService: MockLocationService(),
        photoService: MockPhotoService(),
      );
      addTearDown(form.dispose);

      form.setDescription(
        'Local exercise: connected Citizen report and history.',
      );
      expect(await form.submitReport(), isTrue, reason: form.errorMessage);
      final report = form.submissionResult!;
      expect(repo.hasLocalQueue, isFalse);
      expect(report.syncState, SyncState.serverAcknowledged);
      expect(report.location, isNull);
      expect(report.serverReceivedAt, isNotNull);

      final reopened = RemoteEmergencyRepository(
        apiClient: api,
        requireAuthenticatedReceipt: true,
      );
      addTearDown(reopened.dispose);
      final reports = await reopened.getMyReports(requireServerResult: true);
      expect(
        reports.where((item) => item.incidentId == report.incidentId),
        hasLength(1),
      );
      final events = await reopened.getStatusHistory(report.incidentId!);
      expect(events.first.status, IncidentStatus.reported);
    },
    skip: fixture == null
        ? 'Requires the existing local exercise fixture.'
        : false,
  );
}

import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/core/config/app_config.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/report_emergency/report_emergency_screen.dart';
import 'package:mobile_app/main.dart';

void main() {
  testWidgets('browser reporting guidance is scoped to the report form', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 820);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = ApiClient(
      baseUrl: 'https://test.example.invalid/api',
      initialToken: 'fixture-only',
      client: MockClient(
        (request) async => http.Response(
          '{"success":true,"data":{"items":[]}}',
          200,
          headers: {'content-type': 'application/json'},
        ),
      ),
    );
    addTearDown(api.dispose);
    await tester.pumpWidget(
      buildCitizenApp(AppConfig.development(), apiClient: api),
    );
    await tester.pumpAndSettle();
    final warning = find.text(
      'Online only. This browser cannot save reports or SOS offline.',
    );
    expect(warning, findsNothing);
    final navigator = tester.state<NavigatorState>(find.byType(Navigator));
    navigator.pushNamed('/report_emergency');
    await tester.pumpAndSettle();
    expect(find.byType(ReportEmergencyScreen), findsOneWidget);
    expect(warning, findsNothing);
    final form = find.byType(SingleChildScrollView);
    await tester.drag(form.first, const Offset(0, -900));
    await tester.pumpAndSettle();
    expect(find.text('6. Optional photo'), findsOneWidget);
    expect(find.text('Choose photo'), findsOneWidget);
    expect(
      find.text('An internet connection is required to submit this report.'),
      kIsWeb ? findsOneWidget : findsNothing,
    );
    expect(tester.takeException(), isNull);
  });
  testWidgets(
    'retries an unconfirmed report and reloads already-opened history',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(390, 820);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final submissions = <Map<String, dynamic>>[];
      Map<String, dynamic>? saved;
      var historyDown = false;
      var reads = 0;
      const reportId = 'de305d54-75b4-431b-adb2-eb6b9e546014';
      const stamp = '2026-12-02T15:20:00.000Z';
      http.Response reply(Object body, [int status = 200]) => http.Response(
        jsonEncode(body),
        status,
        headers: {'content-type': 'application/json'},
      );
      final api = ApiClient(
        baseUrl: 'https://test.example.invalid/api',
        initialToken: 'fixture-only',
        client: MockClient((request) async {
          final path = request.url.path;
          if (path == '/api/v1/emergencies') {
            if (request.method == 'POST') {
              final payload = jsonDecode(request.body) as Map<String, dynamic>;
              submissions.add(payload);
              if (submissions.length == 1) {
                return reply({
                  'success': false,
                  'error': {'code': 'SERVICE_UNAVAILABLE'},
                }, 503);
              }
              saved = {
                ...payload,
                'id': reportId,
                'status': 'RECEIVED',
                'verificationStatus': 'UNVERIFIED',
                'receivedAt': stamp,
              };
              return reply({
                'success': true,
                'requestId': 'request-fixture',
                'data': {
                  'reportId': reportId,
                  'incident_id': reportId,
                  'clientSubmissionId': payload['clientSubmissionId'],
                  'status': 'RECEIVED',
                  'receivedAt': stamp,
                  'duplicate': true,
                  'committed': true,
                },
              });
            }
            reads++;
            if (historyDown) {
              return reply({
                'success': false,
                'error': {'code': 'SERVICE_UNAVAILABLE'},
              }, 503);
            }
            return reply({
              'success': true,
              'data': {
                'items': [?saved],
                'nextCursor': null,
              },
            });
          }
          if (path == '/api/v1/emergencies/$reportId') {
            return reply({'success': true, 'data': saved});
          }
          if (path == '/api/v1/emergencies/$reportId/history') {
            return reply({
              'success': true,
              'data': {
                'items': [
                  {'newStatus': 'RECEIVED', 'createdAt': stamp},
                ],
              },
            });
          }
          return reply({
            'success': true,
            'data': {'items': []},
          });
        }),
      );
      addTearDown(api.dispose);
      await tester.pumpWidget(
        buildCitizenApp(AppConfig.development(), apiClient: api),
      );
      await tester.pumpAndSettle();
      final navigator = tester.state<NavigatorState>(find.byType(Navigator));
      navigator.pushNamed('/my_reports');
      await tester.pumpAndSettle();
      expect(find.text('No Reports Submitted'), findsOneWidget);
      navigator.pop();
      await tester.pumpAndSettle();

      navigator.pushNamed('/report_emergency');
      await tester.pumpAndSettle();
      const description = 'Synthetic browser exercise report.';
      await tester.enterText(find.byType(TextFormField).first, description);
      final submit = find.text('SUBMIT EMERGENCY REPORT');
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Backend receipt could not be confirmed'),
        findsOneWidget,
      );
      expect(submissions.single['locationSource'], 'LOCATION_UNAVAILABLE');
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(submissions, hasLength(2));
      expect(submissions.first, submissions.last);
      expect(find.text('Report Received by Server'), findsOneWidget);
      final receiptLink = find.text('VIEW IN MY REPORTS');
      await tester.ensureVisible(receiptLink);
      await tester.tap(receiptLink);
      await tester.pumpAndSettle();
      expect(reads, greaterThanOrEqualTo(2));
      expect(find.text(description), findsOneWidget);
      expect(find.text('Server ID: $reportId'), findsOneWidget);

      historyDown = true;
      await tester.tap(find.byTooltip('Refresh reports'));
      await tester.pumpAndSettle();
      expect(
        find.text('Failed to load your emergency reports.'),
        findsOneWidget,
      );
      expect(find.text(description), findsOneWidget);
      final details = find.textContaining('View incident');
      await tester.ensureVisible(details);
      await tester.tap(details);
      await tester.pumpAndSettle();
      expect(find.text('Status history'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}

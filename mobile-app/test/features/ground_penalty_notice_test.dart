import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/report_emergency/ground_penalty_notice.dart';

void main() {
  testWidgets('notice acknowledgment opens a separate citizen appeal', (
    tester,
  ) async {
    final actions = <Map<String, dynamic>>[];
    var status = 'NOTICE_PENDING';
    final api = ApiClient(
      baseUrl: 'https://fixture.invalid/api',
      client: MockClient((request) async {
        expect(request.url.path, endsWith('/ground-reports/fixture/penalty'));
        if (request.method == 'POST') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          actions.add(body);
          status = body['action'] == 'ACKNOWLEDGE_NOTICE'
              ? 'RESPONSE_OPEN'
              : 'APPEALED';
        }
        return http.Response(
          jsonEncode({
            'success': true,
            'data': {
              'case': {
                'id': 'case-1',
                'status': status,
                'points': 7,
                'noticeReason': 'A verified fixture finding.',
                'evidenceRef': 'Review 2',
                'policy': {'version': 'fixture'},
                'events': [],
                'entries': [],
              },
            },
          }),
          200,
        );
      }),
    );
    addTearDown(api.dispose);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: GroundPenaltyNotice(api: api, reportId: 'fixture'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Acknowledge notice'), findsOneWidget);
    expect(find.text('Submit appeal'), findsNothing);
    await tester.tap(find.text('Acknowledge notice'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byType(TextField),
      'Independent evidence supports my appeal.',
    );
    await tester.tap(find.text('Submit appeal'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Case case-1 · appealed'), findsOneWidget);
    expect(actions, [
      {'action': 'ACKNOWLEDGE_NOTICE'},
      {
        'action': 'APPEAL',
        'reason': 'Independent evidence supports my appeal.',
      },
    ]);
  });
}

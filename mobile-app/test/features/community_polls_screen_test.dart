import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/polls/community_polls_screen.dart';
import 'package:provider/provider.dart';

void main() {
  testWidgets('poll requires consent and confirms durable vote after retry', (
    tester,
  ) async {
    const id = '1d111111-1111-4111-8111-111111111111';
    var submissions = 0;
    final api = ApiClient(
      baseUrl: 'https://resq.fixture.invalid',
      client: MockClient((request) async {
        expect(request.url.path, startsWith('/api/v1/polls/$id'));
        if (request.method == 'POST') {
          submissions++;
          expect(jsonDecode(request.body), {'consent': true, 'option': 1});
          if (submissions == 1) {
            return http.Response(
              jsonEncode({'success': false, 'error': {'message': 'Connection lost. Retry.'}}),
              503,
            );
          }
          return http.Response(jsonEncode({'success': true, 'data': {'voted': true}}), 200);
        }
        return http.Response(jsonEncode({'success': true, 'data': {
          'id': id, 'status': 'OPEN', 'title': 'Service priority', 'purpose': 'Choose a service priority.',
          'jurisdictionKey': 'north', 'options': ['Shelter', 'Water'], 'voted': submissions == 2,
          'results': null,
        }}), 200);
      }),
    );
    addTearDown(api.dispose);
    await tester.pumpWidget(Provider<ApiClient>.value(value: api,
      child: const MaterialApp(home: CommunityPollsScreen(pollId: id))));
    await tester.pumpAndSettle();
    final submit = find.widgetWithText(FilledButton, 'Submit response');
    await tester.tap(find.widgetWithText(ChoiceChip, 'Water'));
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(submit).onPressed, isNull);
    await tester.tap(find.byType(Checkbox));
    await tester.pumpAndSettle();
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(find.text('Connection lost. Retry.'), findsOneWidget);
    expect(find.text('Your response was recorded.'), findsNothing);
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(find.text('Your response was recorded.'), findsOneWidget);
    expect(submissions, 2);
  });
}

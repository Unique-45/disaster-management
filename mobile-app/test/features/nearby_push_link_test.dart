import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/nearby/nearby_inbox_screen.dart';
import 'package:mobile_app/features/nearby/android_push.dart';
import 'package:provider/provider.dart';

void main() {
  testWidgets(
    'linked SOS uses its scoped lookup and does not acknowledge on open',
    (tester) async {
      const id = '04e74cd4-838c-47b1-9778-98d3f4537515';
      const path = '/api/v1/nearby/inbox';
      final calls = <String>[];
      final api = ApiClient(
        baseUrl: 'https://fixture.invalid',
        client: MockClient((request) async {
          calls.add('${request.method} ${request.url.path}');
          final data = switch (request.url.path) {
            path => {'items': []},
            '$path/$id' => {
              'id': id,
              'reportKind': 'QUICK_SOS',
              'incidentType': 'FLOOD',
              'severity': 'HIGH',
              'active': false,
              'distanceBand': 'WITHIN_5_KM',
            },
            _ => {'openedAt': '2026-12-02T00:00:00Z'},
          };
          return http.Response(
            jsonEncode({'success': true, 'data': data}),
            200,
          );
        }),
      );
      addTearDown(api.dispose);
      await tester.pumpWidget(
        Provider<ApiClient>.value(
          value: api,
          child: const MaterialApp(home: NearbyInboxScreen(linkedNoticeId: id)),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Nearby Quick SOS'), findsOneWidget);
      expect(calls, contains('GET $path/$id'));
      expect(calls, contains('PATCH $path/$id/open'));
      expect(calls.any((call) => call.endsWith('/acknowledge')), isFalse);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets('in-app recipient can explicitly acknowledge without push', (tester) async {
    expect(AndroidPush.enabled, isFalse);
    const id = '04e74cd4-838c-47b1-9778-98d3f4537515';
    const path = '/api/v1/nearby/inbox';
    final calls = <String>[];
    final api = ApiClient(
      baseUrl: 'https://fixture.invalid',
      client: MockClient((request) async {
        calls.add('${request.method} ${request.url.path}');
        final acknowledged = calls.contains('PATCH $path/$id/acknowledge');
        final data = request.url.path == path ? {'items': [{
          'id': id, 'reportKind': 'QUICK_SOS', 'incidentType': 'FLOOD',
          'severity': 'UNKNOWN', 'active': true,
          'distanceBand': 'WITHIN_5_KM', 'response': 'NONE',
          'expiresAt': '2099-01-01T00:00:00Z',
          if (acknowledged) 'acknowledgedAt': '2026-12-02T00:00:00Z',
        }]} : {'openedAt': '2026-12-02T00:00:00Z'};
        return http.Response(jsonEncode({'success': true, 'data': data}), 200);
      }),
    );
    addTearDown(api.dispose);
    await tester.pumpWidget(Provider<ApiClient>.value(
      value: api, child: const MaterialApp(home: NearbyInboxScreen()),
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Nearby Quick SOS'));
    await tester.pumpAndSettle();
    expect(calls, contains('PATCH $path/$id/open'));
    expect(calls, isNot(contains('PATCH $path/$id/acknowledge')));
    await tester.tap(find.text('Acknowledge'));
    await tester.pumpAndSettle();
    expect(calls.where((call) => call.endsWith('/acknowledge')), hasLength(1));
    expect(find.textContaining('Acknowledged'), findsOneWidget);
  });
}

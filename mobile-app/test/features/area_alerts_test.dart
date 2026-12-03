import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/core/widgets/area_lookup.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/alerts/area_alerts_screen.dart';
import 'package:provider/provider.dart';

void main() {
  testWidgets('checks a selected area without GPS and identifies simulations', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(850, 1100);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final requests = <Object?>[];
    final api = ApiClient(
      baseUrl: 'https://fixture.invalid',
      initialToken: 'citizen-session',
      client: MockClient((request) async {
        expect(request.url.path, '/api/v1/disaster-alerts/feed');
        requests.add(jsonDecode(request.body));
        final now = DateTime.now().toUtc();
        return http.Response(
          jsonEncode({
            'success': true,
            'data': {
              'items': [
                {
                  'id': 'exercise-alert',
                  'title': 'Flood response drill',
                  'description': 'Local simulation alert.',
                  'severity': 'HIGH',
                  'area': 'Mumbai',
                  'source': 'Local demo exercise',
                  'type': 'FLOOD',
                  'status': 'PUBLISHED',
                  'sourceKind': 'DEMO',
                  'publishedAt': now.toIso8601String(),
                  'expiresAt': now
                      .add(const Duration(hours: 1))
                      .toIso8601String(),
                },
              ],
            },
          }),
          200,
        );
      }),
    );
    addTearDown(api.dispose);
    Widget app({AreaPoint? point}) => Provider<ApiClient>.value(
      value: api,
      child: MaterialApp(home: AreaAlertsScreen(initialArea: point)),
    );
    await tester.pumpWidget(app());
    await tester.tap(find.text('Enter coordinates'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Latitude'),
      '91',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Longitude'),
      '72.8777',
    );
    await tester.tap(find.text('Check area alerts'));
    await tester.pumpAndSettle();
    expect(requests, isEmpty);
    expect(find.text('Enter a value from -90 to 90'), findsOneWidget);

    await tester.enterText(
      find.widgetWithText(TextFormField, 'Latitude'),
      '19.076',
    );
    await tester.tap(find.text('Check area alerts'));
    await tester.pumpAndSettle();
    expect(requests, [
      {'latitude': 19.076, 'longitude': 72.8777},
    ]);
    expect(find.text('Flood response drill'), findsOneWidget);
    expect(find.textContaining('Simulation · FLOOD'), findsOneWidget);
    await tester.tap(find.text('Flood response drill'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Local exercise'), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await tester.pumpWidget(app(point: (latitude: 19.076, longitude: 72.8777)));
    await tester.pumpAndSettle();
    expect(requests, hasLength(2));
    expect(find.text('Flood response drill'), findsOneWidget);
  });
}

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/alerts/area_alerts_screen.dart';
import 'package:mobile_app/features/weather/local_conditions.dart';
import 'package:mobile_app/features/weather/local_conditions_cards.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:provider/provider.dart';

void main() {
  testWidgets('denied location leaves the weather area unset', (tester) async {
    final api = ApiClient(
      baseUrl: 'https://fixture.invalid',
      client: MockClient((_) async => fail('No area should be requested')),
    );
    final conditions = LocalConditions(api);
    try {
      final location = MockLocationService()
        ..setPermissionStatus(LocationPermissionStatus.permanentlyDenied);
      await conditions.start(location);
      expect(conditions.point, isNull);
      expect(conditions.areaLabel, 'Weather area unavailable');
    } finally {
      conditions.dispose();
      api.dispose();
    }
  });

  testWidgets('automatic forecast and warnings stay visible across pages', (
    tester,
  ) async {
    var forecasts = 0;
    var warningFetches = 0;
    var online = true;
    var published = false;
    final api = ApiClient(
      baseUrl: 'https://fixture.invalid',
      initialToken: 'citizen',
      client: MockClient((request) async {
        if (request.url.path.endsWith('/weather/current')) {
          forecasts++;
          expect(jsonDecode(request.body), {
            'latitude': 28.61,
            'longitude': 77.21,
          });
          if (!online) return http.Response('{"success":false}', 503);
          final now = DateTime.now().toIso8601String();
          return http.Response(
            jsonEncode({
              'success': true,
              'data': {
                'state': 'CURRENT',
                'source': 'Open-Meteo',
                'retrievedAt': now,
                'current': {
                  'temperatureC': 25,
                  'validAt': now,
                  'weatherCode': 0,
                },
                'forecast': [],
              },
            }),
            200,
          );
        }
        expect(request.url.path, endsWith('/disaster-alerts/feed'));
        warningFetches++;
        if (!online) return http.Response('{"success":false}', 503);
        return http.Response(
          jsonEncode({
            'success': true,
            'data': {
              'items': [
                if (published)
                  {
                    'id': 'fixture-alert',
                    'type': 'FLOOD',
                    'area': 'Delhi fixture',
                    'publishedAt': DateTime.now().toIso8601String(),
                    'title': 'Flood response drill',
                    'description': 'Exercise',
                    'status': 'PUBLISHED',
                    'sourceKind': 'DEMO',
                    'source': 'Local demo exercise',
                    'severity': 'HIGH',
                    'expiresAt': DateTime.now()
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
    final location = MockLocationService()
      ..setPermissionStatus(LocationPermissionStatus.granted);
    final conditions = LocalConditions(api);
    addTearDown(api.dispose);
    try {
      await conditions.start(location);

      Widget page(Widget child) => ChangeNotifierProvider.value(
        value: conditions,
        child: MaterialApp(
          home: Scaffold(body: child),
          routes: {'/area_alerts': (_) => const AreaAlertsScreen()},
        ),
      );
      await tester.pumpWidget(page(const LocalWeatherCard()));
      expect(find.text('Local weather · 25 °C'), findsOneWidget);
      expect(find.textContaining('28.61, 77.21'), findsOneWidget);

      await tester.pumpWidget(page(const PublishedAlertsCard()));
      expect(find.text('No active published alerts'), findsOneWidget);
      expect(forecasts, 1);
      expect(warningFetches, 1);
      await tester.tap(find.text('No active published alerts'));
      await tester.pumpAndSettle();
      expect(find.text('Local weather · 25 °C'), findsOneWidget);
      expect(find.text('Update location'), findsOneWidget);
      expect(find.text('No published alerts for this area.'), findsOneWidget);
      expect(forecasts, 1);
      expect(warningFetches, 1);
      await tester.pageBack();
      await tester.pumpAndSettle();

      published = true;
      await conditions.refresh();
      await tester.pump();
      expect(find.text('Active disaster alerts'), findsOneWidget);
      expect(find.text('Flood response drill'), findsOneWidget);
      expect(find.textContaining('Simulation'), findsOneWidget);

      online = false;
      await conditions.refresh();
      await tester.pump();
      expect(find.text('Saved disaster alerts'), findsOneWidget);
      await tester.pumpWidget(page(const LocalWeatherCard()));
      expect(find.text('Local weather · 25 °C'), findsOneWidget);
      expect(find.textContaining('Saved / stale forecast'), findsOneWidget);
    } finally {
      await tester.pumpWidget(const SizedBox.shrink());
      conditions.dispose();
    }
  });
}

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/weather/weather_screen.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:provider/provider.dart';

void main() {
  testWidgets('weather uses approximate coordinates and labels cached data after failure', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final requests = <Map<String, dynamic>>[];
    var available = true;
    final api = ApiClient(
      baseUrl: 'https://fixture.invalid',
      client: MockClient((request) async {
        expect(request.url.path, endsWith('/weather/current'));
        requests.add(jsonDecode(request.body) as Map<String, dynamic>);
        if (!available) return http.Response('{"success":false}', 503);

        final now = DateTime.now().toUtc().toIso8601String();
        return http.Response(jsonEncode({
          'success': true,
          'data': {
            'state': 'CURRENT',
            'source': 'Open-Meteo',
            'retrievedAt': now,
            'current': {
              'validAt': now,
              'temperatureC': 26,
              'humidityPercent': 58,
              'windKmh': 12,
              'weatherCode': 1,
            },
            'forecast': [
              {'day': '2026-12-03', 'maxC': 28, 'minC': 19, 'weatherCode': 2},
            ],
          },
        }), 200);
      }),
    );
    addTearDown(api.dispose);
    await tester.pumpWidget(Provider<ApiClient>.value(
      value: api,
      child: const MaterialApp(
        home: WeatherScreen(initialArea: (latitude: 28.6139, longitude: 77.2090)),
      ),
    ));
    await tester.pumpAndSettle();

    expect(requests.single, {'latitude': 28.61, 'longitude': 77.21});
    expect(find.text('Current conditions'), findsOneWidget);
    expect(find.text('26 °C'), findsOneWidget);
    expect(find.text('Source · Open-Meteo'), findsOneWidget);

    available = false;
    await tester.tap(find.byTooltip('Refresh weather'));
    await tester.pumpAndSettle();
    expect(requests, hasLength(2));
    expect(find.text('Current conditions'), findsNothing);
    expect(find.text('Weather data · Stale'), findsOneWidget);
    expect(find.text('26 °C'), findsOneWidget);
    final forecast = find.text('Three-day forecast (UTC)');
    await tester.scrollUntilVisible(forecast, 120);
    expect(forecast, findsOneWidget);
  });

  testWidgets('queued area refreshes to attributed intelligence while direct weather is unavailable', (tester) async {
    tester.view.physicalSize = const Size(1000, 1400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final calls = <String>[];
    var ready = false;
    final api = ApiClient(baseUrl: 'https://fixture.invalid', initialToken: 'fixture-session',
      client: MockClient((request) async {
        calls.add(request.url.path);
        if (!request.url.path.endsWith('/local-intelligence')) {
          return http.Response('{"success":false,"error":{"code":"WEATHER_UNAVAILABLE"}}', 503);
        }
        final now = DateTime.now().toUtc();
        return http.Response(jsonEncode({'success': true, 'data': {
          'state': ready ? 'READY' : 'QUEUED',
          'assessedAt': ready ? now.toIso8601String() : null,
          'validUntil': now.add(const Duration(minutes: 10)).toIso8601String(),
          'result': ready ? {
            'mode': 'SIMULATED', 'acceptedReports': 2, 'coverageLimited': false,
            'forecast': {'rain_mm': 3, 'wind_kmh': 12, 'temp_c': 25, 'rainClass': 'moderate', 'evidenceStrength': 'LIMITED'},
            'sources': [{'name': 'Fixture weather source', 'validAt': now.toIso8601String(), 'fetchedAt': now.toIso8601String()}],
            'providers': [{'name': 'Fixture weather source', 'status': 'CACHED'}],
            'communityObservations': [{'kind': 'heavy_rain', 'count': 2}],
            'verifiedIncidents': [{'kind': 'FLOOD', 'count': 1}],
            'limitations': ['Estimated conditions are uncertain.'],
          } : null,
        }}), 200);
      }));
    addTearDown(api.dispose);
    await tester.pumpWidget(MultiProvider(providers: [
      Provider<ApiClient>.value(value: api),
      Provider<LocationService>.value(value: MockLocationService()),
    ], child: const MaterialApp(home: WeatherScreen())));
    await tester.tap(find.text('Use current location'));
    await tester.pumpAndSettle();
    expect(find.text('This area is queued for background assessment.'), findsOneWidget);
    expect(calls.where((path) => path.endsWith('/local-intelligence')), hasLength(1));
    ready = true;
    await tester.tap(find.byTooltip('Refresh weather'));
    await tester.pumpAndSettle();
    expect(find.text('Simulation · Fixture weather data'), findsOneWidget);
    expect(find.text('Reviewed community observations · 2 distinct reports'), findsOneWidget);
    expect(find.text('Authority-verified incidents'), findsOneWidget);
    expect(find.text('Fixture weather source · Cached forecast'), findsOneWidget);
    expect(find.text('This area is queued for background assessment.'), findsNothing);
  });
}

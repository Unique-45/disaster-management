import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/learning/learning_screen.dart';
import 'package:provider/provider.dart';

void main() {
  testWidgets('offline lessons show the last check and exclude expired or future reviews', (tester) async {
    final directory = Directory.systemTemp.createTempSync('resq-learning-test-');
    addTearDown(() => directory.deleteSync(recursive: true));
    final cache = File('${directory.path}/catalog.json');
    final now = DateTime.now();
    final checked = now.subtract(const Duration(hours: 2)).toUtc().toIso8601String();
    Map<String, dynamic> lesson(String title, DateTime review, DateTime expiry) => {
      'title': title, 'reviewedAt': review.toIso8601String(),
      'expiresAt': expiry.toIso8601String(), 'locale': 'en', 'content': ['Synthetic fixture'],
    };
    cache.writeAsStringSync(jsonEncode({
      'enabled': true, 'version': 'offline-v1', 'checkedAt': checked,
      'lessons': [
        lesson('Expired fixture', now.subtract(const Duration(days: 2)), now.subtract(const Duration(days: 1))),
        lesson('Future review', now.add(const Duration(hours: 1)), now.add(const Duration(hours: 2))),
        lesson('Available fixture', now.subtract(const Duration(hours: 3)), now.add(const Duration(hours: 1))),
      ],
    }));
    final api = ApiClient(baseUrl: 'https://resq.fixture.invalid',
      client: MockClient((_) async => http.Response('{}', 503)));
    addTearDown(api.dispose);
    await tester.runAsync(() async {
      await tester.pumpWidget(Provider<ApiClient>.value(value: api,
        child: MaterialApp(home: LearningScreen(resolveCache: (_) async => cache))));
      for (var attempt = 0; attempt < 50 && find.text('Available fixture').evaluate().isEmpty; attempt++) {
        await Future<void>.delayed(const Duration(milliseconds: 10));
        await tester.pump();
      }
    });
    expect(find.text('Last online check $checked'), findsOneWidget);
    expect(find.text('Content version offline-v1'), findsOneWidget);
    expect(find.text('Expired fixture'), findsNothing);
    expect(find.text('Future review'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('learning shows reviewed version and excludes expired guidance', (
    tester,
  ) async {
    final now = DateTime.now();
    final api = ApiClient(
      baseUrl: 'https://resq.fixture.invalid',
      client: MockClient((request) async {
        expect(request.url.path, '/api/v1/learning');
        return http.Response(
          jsonEncode({
            'success': true,
            'data': {
              'enabled': true,
              'version': 'fixture-1',
              'lessons': [
                {'title': 'Expired lesson', 'expiresAt': now.toIso8601String()},
                {
                  'title': 'Current lesson',
                  'expiresAt': now
                      .add(const Duration(hours: 1))
                      .toIso8601String(),
                  'reviewedAt': now
                      .subtract(const Duration(days: 1))
                      .toIso8601String(),
                  'content': ['Synthetic lesson content'],
                  'source': 'https://authority.fixture.invalid',
                  'reviewerReference': 'fixture-review',
                  'locale': 'en',
                  'format': 'TEXT',
                },
              ],
            },
          }),
          200,
        );
      }),
    );
    addTearDown(api.dispose);
    await tester.pumpWidget(
      Provider<ApiClient>.value(
        value: api,
        child: MaterialApp(
          home: LearningScreen(resolveCache: (_) async => null),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Expired lesson'), findsNothing);
    expect(
      find.textContaining('supplement official emergency guidance'),
      findsOneWidget,
    );
    expect(find.text('Content version fixture-1'), findsOneWidget);
    await tester.tap(find.text('Current lesson'));
    await tester.pumpAndSettle();
    expect(find.text('Synthetic lesson content'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}

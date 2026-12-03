import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/settings/missing_person_exercise.dart';
import 'package:provider/provider.dart';

void main() {
  testWidgets(
    'citizen history requires a matching record and only shows citizen-facing event fields',
    (tester) async {
      const path = '/api/v1/missing-person-exercises';
      const id = 'f4423cad-7b2d-4e8d-9f56-793d75b9e280';
      const item = {
        'id': id,
        'alias': 'exercise-lake',
        'status': 'SIGHTING_PENDING',
      };
      var attempts = 0;
      final api = ApiClient(
        baseUrl: 'https://resq.example.invalid',
        initialToken: 'fixture',
        client: MockClient((request) async {
          expect(request.headers['Authorization'], 'Bearer fixture');
          if (request.url.path == path) {
            return http.Response(
              jsonEncode({
                'success': true,
                'data': {
                  'items': [item],
                },
              }),
              200,
            );
          }
          expect(request.url.path, '$path/$id');
          return http.Response(
            jsonEncode({
              'success': true,
              'data': {
                ...item,
                if (++attempts == 1) 'id': 'different-case',
                'events': [
                  {
                    'action': 'SIGHTING',
                    'createdAt': '2026-12-02T06:00:00Z',
                    'exerciseReference': 'private-reference',
                    'actorId': 'private-actor',
                  },
                ],
              },
            }),
            200,
          );
        }),
      );
      await tester.pumpWidget(
        Provider<ApiClient>.value(
          value: api,
          child: const MaterialApp(home: MissingPersonExercise()),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('exercise-lake'), findsOneWidget);
      await tester.tap(find.text('exercise-lake'));
      await tester.pumpAndSettle();
      expect(find.byType(AlertDialog), findsNothing);
      expect(
        find.text('Exercise case information is unavailable.'),
        findsOneWidget,
      );
      await tester.tap(find.text('exercise-lake'));
      await tester.pumpAndSettle();
      expect(
        find.text('Current status: Sighting under review'),
        findsOneWidget,
      );
      expect(find.text('Sighting reported'), findsOneWidget);
      expect(find.textContaining('private-'), findsNothing);
    },
  );
}

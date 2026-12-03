import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_assistance_repository.dart';
import 'package:mobile_app/features/assistance/assistance_controller.dart';
import 'package:mobile_app/features/assistance/assistance_screen.dart';
import 'package:provider/provider.dart';

void main() {
  testWidgets(
    'nearby supply form retains input and request ID until the backend confirms',
    (tester) async {
      const notificationId = 'c661143f-1c72-4b58-838e-a11a1ad63c9c';
      const incidentId = 'dcb92b32-45d5-47df-90dc-6a4f9e582250';
      final submissions = <Map<String, dynamic>>[];
      Map<String, dynamic>? recorded;
      final api = ApiClient(
        baseUrl: 'https://resq.example.invalid',
        initialToken: 'test-session',
        client: MockClient((request) async {
          expect(request.url.path, '/api/v1/assistance-offers');
          expect(request.headers['Authorization'], 'Bearer test-session');
          if (request.method == 'GET') {
            expect(request.url.queryParameters['mine'], 'true');
            return http.Response(
              jsonEncode({
                'success': true,
                'data': {
                  'items': [?recorded],
                },
              }),
              200,
            );
          }
          final data = jsonDecode(request.body) as Map<String, dynamic>;
          submissions.add(data);
          expect(data['nearbyNotificationId'], notificationId);
          expect(data.containsKey('incidentId'), isFalse);
          expect(data['assistanceType'], 'FOOD_WATER');
          expect(data['message'], 'Four sealed water bottles.');
          recorded = {
            'id': data['id'],
            'incidentId': incidentId,
            'assistanceType': 'FOOD_WATER',
            'message': data['message'],
            'status': 'OFFERED',
            'createdAt': DateTime.utc(2026, 12, 2).toIso8601String(),
          };
          return http.Response(
            jsonEncode({
              'success': true,
              'requestId': 'test-request',
              'data': {
                ...recorded!,
                'nearbyNotificationId': submissions.length == 1
                    ? 'wrong-notification'
                    : notificationId,
                'committed': true,
                'duplicate': submissions.length > 1,
              },
            }),
            submissions.length == 1 ? 201 : 200,
          );
        }),
      );

      await tester.pumpWidget(
        ChangeNotifierProvider(
          create: (_) => AssistanceController(
            assistanceRepository: RemoteAssistanceRepository(apiClient: api),
          ),
          child: const MaterialApp(
            home: AssistanceScreen(
              connected: true,
              nearbyNotificationId: notificationId,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byType(TextField),
        'Four sealed water bottles.',
      );
      final submit = find.text('SUBMIT ASSISTANCE OFFER');
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(
        find.textContaining('receipt could not be confirmed'),
        findsOneWidget,
      );
      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        'Four sealed water bottles.',
      );
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(submissions, hasLength(2));
      expect(submissions[0]['id'], submissions[1]['id']);
      expect(find.text('Assistance offer received.'), findsOneWidget);
      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        isEmpty,
      );
    },
  );
}

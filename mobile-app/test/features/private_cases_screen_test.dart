import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/local/protected_report_store.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/settings/private_cases_screen.dart';
import 'package:provider/provider.dart';

class _DraftStore implements ProtectedReportStore {
  Map<String, dynamic>? draft;

  @override
  Future<Map<String, dynamic>?> compensationDraft() async => draft;

  @override
  Future<void> saveCompensationDraft(Map<String, dynamic> value) async {
    draft = value;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  testWidgets('an incomplete protected compensation draft reopens offline', (
    tester,
  ) async {
    final store = _DraftStore();
    var offline = false;
    final api = ApiClient(
      baseUrl: 'https://resq.example.invalid',
      initialToken: 'fixture',
      client: MockClient((request) async {
        expect(request.method, 'GET');
        if (offline) return http.Response('{}', 503);
        final data = request.url.path.endsWith('/policy')
            ? {
                'currency': 'INR',
                'categories': ['PROPERTY'],
              }
            : {'items': []};
        return http.Response(jsonEncode({'success': true, 'data': data}), 200);
      }),
    );
    addTearDown(api.dispose);
    Widget app() => MultiProvider(
      providers: [
        Provider<ApiClient>.value(value: api),
        Provider<ProtectedReportStore?>.value(value: store),
      ],
      child: const MaterialApp(home: PrivateCasesScreen(compensation: true)),
    );
    await tester.pumpWidget(app());
    await tester.pumpAndSettle();
    await tester.tap(find.text('Start application'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Applicant name'),
      'Fixture applicant',
    );
    final save = find.text('Save draft on this device');
    await tester.scrollUntilVisible(
      save,
      350,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(save);
    await tester.pumpAndSettle();
    expect(store.draft?['fields']['applicantName'], 'Fixture applicant');
    expect(store.draft?['pending'], isNull);
    await tester.pumpWidget(const SizedBox());
    offline = true;
    await tester.pumpWidget(app());
    await tester.pumpAndSettle();
    await tester.tap(find.text('Open saved application'));
    await tester.pumpAndSettle();
    expect(find.text('Saved draft restored.'), findsOneWidget);
    expect(find.text('Fixture applicant'), findsOneWidget);
    expect(find.text('Currency: INR'), findsOneWidget);
  });

  testWidgets(
    'citizen sees authorized amount and a separate unverified payment state',
    (tester) async {
      const base = '/api/v1/private-cases';
      const id = 'ea93a708-e096-4a88-89c2-6a28bb74d091';
      const item = {
        'id': id,
        'kind': 'COMPENSATION',
        'reference': 'COMP-FIXTURE',
        'status': 'PAYMENT_PROCESSING',
        'approvedMinor': 1200,
        'currency': 'INR',
      };
      final calls = <String>[];
      final api = ApiClient(
        baseUrl: 'https://resq.example.invalid',
        initialToken: 'fixture',
        client: MockClient((request) async {
          expect(request.headers['Authorization'], 'Bearer fixture');
          calls.add(request.url.path);
          final Object data = switch (request.url.path) {
            '$base/policy' => {
              'currency': 'INR',
              'categories': ['PROPERTY'],
            },
            base => {
              'items': [item],
            },
            '$base/$id' => {
              ...item,
              'files': [],
              'actions': [],
              'sightings': [],
              'changes': [
                {
                  'createdAt': '2026-12-02',
                  'status': 'PAYMENT_PROCESSING',
                  'action': 'START_DISBURSEMENT',
                },
              ],
            },
            _ => throw StateError(request.url.path),
          };
          return http.Response(
            jsonEncode({'success': true, 'data': data}),
            200,
          );
        }),
      );
      await tester.pumpWidget(
        Provider<ApiClient>.value(
          value: api,
          child: const MaterialApp(
            home: PrivateCasesScreen(compensation: true),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('COMP-FIXTURE'));
      await tester.pumpAndSettle();
      expect(
        find.text('Authorized amount: 1200 minor units (INR)'),
        findsOneWidget,
      );
      expect(
        find.text('Processing recorded. Settlement is unverified.'),
        findsOneWidget,
      );
      expect(calls, ['$base/policy', base, '$base/$id']);
    },
  );
}

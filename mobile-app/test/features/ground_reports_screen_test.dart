import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/report_emergency/ground_reports_screen.dart';
import 'package:provider/provider.dart';

void main() {
  Future<void> show(
    WidgetTester tester, {
    Map<String, dynamic>? draft,
    Map<String, dynamic>? reward,
  }) async {
    final api = ApiClient(
      baseUrl: 'https://fixture.invalid/api',
      client: MockClient((request) async {
        expect(request.method, 'GET');
        return http.Response(
          jsonEncode({
            'success': true,
            'data': request.url.path.endsWith('/reward')
                ? reward
                : {
                    'items': [
                      if (reward != null)
                        {
                          'id': 'one',
                          'description': 'Fixture observation',
                          'status': 'VERIFIED',
                        },
                    ],
                  },
          }),
          200,
        );
      }),
    );
    addTearDown(api.dispose);
    await tester.binding.setSurfaceSize(const Size(900, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      Provider.value(
        value: api,
        child: MaterialApp(
          home: GroundReportsScreen(rejectedSubmission: draft),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'the report receipt shows both committed wallet entries after correction',
    (tester) async {
      await show(
        tester,
        reward: {
          'state': 'DISABLED',
          'reason': 'REVERSED',
          'entries': [
            {
              'points': 5,
              'citizenReason': 'Confirmed observation',
              'id': 'first',
            },
            {
              'points': -5,
              'citizenReason': 'Independent correction',
              'id': 'second',
            },
          ],
        },
      );
      await tester.ensureVisible(find.text('Fixture observation'));
      await tester.tap(find.text('Fixture observation'));
      await tester.pumpAndSettle();
      expect(
        find.textContaining(
          '5 pts · Confirmed observation · Transaction first',
        ),
        findsOneWidget,
      );
      expect(
        find.textContaining(
          '-5 pts · Independent correction · Transaction second',
        ),
        findsOneWidget,
      );
    },
  );

  testWidgets(
    'a short description and missing photos keep the observation in draft',
    (tester) async {
      await show(tester);
      await tester.enterText(find.byType(TextFormField), 'storm');
      await tester.tap(find.text('Submit observation'));
      await tester.pump();
      expect(find.text('Enter at least 10 characters.'), findsOneWidget);
      expect(find.text('1995 characters remaining'), findsOneWidget);
      await tester.enterText(
        find.byType(TextFormField),
        'Water over the lower footpath',
      );
      await tester.tap(find.text('Submit observation'));
      await tester.pump();
      expect(
        find.text('Add at least one photograph before submitting.'),
        findsOneWidget,
      );
      expect(find.text('0/5 photographs · Draft'), findsOneWidget);
    },
  );

  testWidgets(
    'Android picker recovery reports an error without discarding the draft',
    (tester) async {
      const picker = MethodChannel('plugins.flutter.io/image_picker');
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      messenger.setMockMethodCallHandler(picker, (call) async {
        expect(call.method, 'retrieve');
        return {
          'type': 'image',
          'errorCode': 'camera_interrupted',
          'errorMessage': 'private device diagnostic',
        };
      });
      addTearDown(() => messenger.setMockMethodCallHandler(picker, null));

      await show(
        tester,
        draft: {
          'description': 'Water across the footpath',
          'type': 'FLOOD',
          'imagesBase64': <String>[],
        },
      );

      expect(
        find.text('The previous photo could not be restored.'),
        findsOneWidget,
      );
      expect(find.text('Water across the footpath'), findsOneWidget);
      expect(find.text('0/5 photographs · Draft'), findsOneWidget);
      expect(find.textContaining('private device diagnostic'), findsNothing);
    },
    variant: const TargetPlatformVariant({TargetPlatform.android}),
  );

  testWidgets(
    'a recovered five-photo set can be previewed and individual photos removed',
    (tester) async {
      const png =
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNg+M8AAAICAQB7CYF4AAAAAElFTkSuQmCC';
      await show(
        tester,
        draft: {
          'description': 'Water across the footpath',
          'type': 'FLOOD',
          'imagesBase64': List.filled(5, png),
        },
      );
      expect(find.text('5/5 photographs · Draft'), findsOneWidget);
      expect(find.textContaining('Photo limit reached'), findsOneWidget);
      expect(
        tester
            .widget<OutlinedButton>(
              find.widgetWithText(OutlinedButton, 'Choose photographs'),
            )
            .onPressed,
        isNull,
      );
      await tester.tap(find.text('Photograph 1'));
      await tester.pumpAndSettle();
      expect(find.byType(InteractiveViewer), findsOneWidget);
      Navigator.of(tester.element(find.byType(Dialog))).pop();
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Remove photograph 1'));
      await tester.pumpAndSettle();
      expect(find.text('4/5 photographs · Draft'), findsOneWidget);
      expect(
        tester
            .widget<OutlinedButton>(
              find.widgetWithText(OutlinedButton, 'Choose photographs'),
            )
            .onPressed,
        isNotNull,
      );
    },
  );
}

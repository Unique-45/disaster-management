import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/report_emergency/ground_reports_screen.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:provider/provider.dart';

void main() {
  Future<void> show(
    WidgetTester tester, {
    Map<String, dynamic>? draft,
    Map<String, dynamic>? reward,
    LocationService? location,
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
                : request.url.path.endsWith('/photos')
                ? {
                    'items': [
                      {'position': 1},
                    ],
                  }
                : request.url.path.endsWith('/photos/1')
                ? {
                    'jpegBase64':
                        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNg+M8AAAICAQB7CYF4AAAAAElFTkSuQmCC',
                  }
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
      MultiProvider(
        providers: [
          Provider<ApiClient>.value(value: api),
          if (location != null)
            Provider<LocationService>.value(value: location),
        ],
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
    'capture shows current GPS and a timeout preserves an earlier fix',
    (tester) async {
      final location = MockLocationService()
        ..setMockLocation(
          LocationSnapshot(
            latitude: 19.076,
            longitude: 72.878,
            capturedAt: DateTime.now(),
          ),
        );
      await show(tester, location: location);
      await tester.tap(find.text('Use current location'));
      await tester.pumpAndSettle();
      expect(find.text('GPS location captured'), findsOneWidget);
      expect(find.textContaining('19.07600, 72.87800'), findsOneWidget);
      location.setSimulateTimeout(true);
      await tester.tap(find.text('Update location'));
      await tester.pumpAndSettle();
      expect(find.text('GPS location captured'), findsOneWidget);
      expect(find.textContaining('Location capture failed'), findsOneWidget);
    },
  );

  testWidgets('report history opens an owner photo preview', (tester) async {
    await show(tester, reward: {});
    final photos = find.text('View saved photographs');
    await tester.scrollUntilVisible(
      photos,
      220,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(photos);
    await tester.pumpAndSettle();
    expect(find.text('Submitted photos'), findsOneWidget);
    expect(find.text('Photograph 1'), findsOneWidget);
    expect(find.byType(InteractiveViewer), findsOneWidget);
  });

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

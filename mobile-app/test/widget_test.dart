import 'dart:convert';

import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/app.dart';
import 'package:mobile_app/core/constants/app_constants.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_emergency_repository.dart';
import 'package:mobile_app/data/repositories/alert_repository.dart';
import 'package:mobile_app/data/repositories/assistance_repository.dart';
import 'package:mobile_app/data/repositories/emergency_repository.dart';
import 'package:mobile_app/data/repositories/route_repository.dart';
import 'package:mobile_app/features/alerts/alerts_controller.dart';
import 'package:mobile_app/features/assistance/assistance_controller.dart';
import 'package:mobile_app/features/home/home_controller.dart';
import 'package:mobile_app/features/incident_details/incident_details_controller.dart';
import 'package:mobile_app/features/map/map_controller.dart';
import 'package:mobile_app/features/my_reports/my_reports_controller.dart';
import 'package:mobile_app/features/nearby_incidents/nearby_incidents_controller.dart';
import 'package:mobile_app/features/profile/profile_controller.dart';
import 'package:mobile_app/features/report_emergency/report_emergency_controller.dart';
import 'package:mobile_app/mock/mock_alert_repository.dart';
import 'package:mobile_app/mock/mock_emergency_repository.dart';
import 'package:mobile_app/mock/mock_route_repository.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:mobile_app/services/photo_service.dart';
import 'package:provider/provider.dart';

Widget createTestApp({EmergencyRepository? reports}) {
  final emergencyRepo =
      reports ?? MockEmergencyRepository(isSimulatedOnline: true);
  final alertRepo = MockAlertRepository();
  final routeRepo = MockRouteRepository();
  final assistanceRepo = MockAssistanceRepository();
  final locationService = MockLocationService();
  final photoService = MockPhotoService();

  return MultiProvider(
    providers: [
      Provider<EmergencyRepository>.value(value: emergencyRepo),
      Provider<AlertRepository>.value(value: alertRepo),
      Provider<RouteRepository>.value(value: routeRepo),
      Provider<AssistanceRepository>.value(value: assistanceRepo),
      Provider<LocationService>.value(value: locationService),
      Provider<PhotoService>.value(value: photoService),
      ChangeNotifierProvider(
        create: (_) => HomeController(
          emergencyRepository: emergencyRepo,
          alertRepository: alertRepo,
          locationService: locationService,
        ),
      ),
      ChangeNotifierProvider(
        create: (_) => ReportEmergencyController(
          emergencyRepository: emergencyRepo,
          locationService: locationService,
          photoService: photoService,
        ),
      ),
      ChangeNotifierProvider(
        create: (_) => MyReportsController(emergencyRepository: emergencyRepo),
      ),
      ChangeNotifierProvider(
        create: (_) => IncidentDetailsController(
          emergencyRepository: emergencyRepo,
          assistanceRepository: assistanceRepo,
        ),
      ),
      ChangeNotifierProvider(
        create: (_) =>
            NearbyIncidentsController(emergencyRepository: emergencyRepo),
      ),
      ChangeNotifierProvider(
        create: (_) => MapController(
          emergencyRepository: emergencyRepo,
          routeRepository: routeRepo,
          locationService: locationService,
        ),
      ),
      ChangeNotifierProvider(
        create: (_) =>
            AssistanceController(assistanceRepository: assistanceRepo),
      ),
      ChangeNotifierProvider(
        create: (_) => AlertsController(alertRepository: alertRepo),
      ),
      ChangeNotifierProvider(
        create: (_) => ProfileController(
          emergencyRepository: emergencyRepo,
          alertRepository: alertRepo,
        ),
      ),
    ],
    child: const DisasterApp(),
  );
}

void main() {
  final messenger =
      TestWidgetsFlutterBinding.ensureInitialized().defaultBinaryMessenger;
  const assetChannel = 'flutter/assets';
  const manifestPath = 'AssetManifest.bin';
  const fontPaths = {
    'PlusJakartaSans-Regular.otf',
    'PlusJakartaSans-Medium.otf',
    'PlusJakartaSans-SemiBold.otf',
    'PlusJakartaSans-Bold.otf',
    'PlusJakartaSans-ExtraBold.otf',
  };
  const codec = StandardMessageCodec();

  setUp(() {
    GoogleFonts.config.allowRuntimeFetching = false;
    // These behavior tests use a bundled font instead of fetching typography.
    messenger.setMockMessageHandler(assetChannel, (message) async {
      final path = const StringCodec().decodeMessage(message);
      if (fontPaths.contains(path)) {
        return await messenger.delegate.send(
          assetChannel,
          const StringCodec().encodeMessage('fonts/MaterialIcons-Regular.otf'),
        );
      }
      final bytes = await messenger.delegate.send(assetChannel, message);
      if (path != manifestPath) return bytes;

      final manifest = (codec.decodeMessage(bytes) as Map)
          .cast<String, Object?>();
      return codec.encodeMessage({
        ...manifest,
        for (final font in fontPaths)
          font: [
            {'asset': font},
          ],
      });
    });
  });

  tearDown(() {
    messenger.setMockMessageHandler(assetChannel, null);
    GoogleFonts.config.allowRuntimeFetching = true;
  });

  RemoteEmergencyRepository repositoryWithResponses(
    List<(int, String)> responses,
    List<Map<String, dynamic>> submissions,
  ) => RemoteEmergencyRepository(
    apiClient: ApiClient(
      baseUrl: 'http://mock.example/api',
      client: MockClient((request) async {
        if (request.method == 'GET') {
          return http.Response('{"success":true,"data":{"items":[]}}', 200);
        }
        final (status, code) = responses[submissions.length];
        submissions.add(jsonDecode(request.body) as Map<String, dynamic>);
        return http.Response(
          jsonEncode({
            'success': false,
            'error': {'code': code},
          }),
          status,
        );
      }),
    ),
  );

  testWidgets(
    'Rejected report stays editable and correction submits a new key',
    (tester) async {
      final submissions = <Map<String, dynamic>>[];
      final repo = repositoryWithResponses([
        (400, 'VALIDATION_ERROR'),
        (500, 'INTERNAL_SERVER_ERROR'),
      ], submissions);
      await tester.pumpWidget(createTestApp(reports: repo));
      tester
          .state<NavigatorState>(find.byType(Navigator).first)
          .pushNamed('/report_emergency');
      await tester.pumpAndSettle();

      final description = find.byWidgetPredicate(
        (widget) =>
            widget is TextField &&
            widget.decoration?.hintText?.startsWith('Describe what happened') ==
                true,
      );
      final submit = find.widgetWithText(
        ElevatedButton,
        'SUBMIT EMERGENCY REPORT',
      );
      await tester.ensureVisible(description);
      await tester.enterText(description, 'Flood reported near the town hall');
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      await tester.pumpAndSettle();

      expect(
        find.textContaining('The server rejected this report'),
        findsOneWidget,
      );
      expect(find.textContaining('Waiting to Sync'), findsNothing);
      expect(find.text('Report Received by Server'), findsNothing);
      expect(tester.widget<ElevatedButton>(submit).onPressed, isNull);
      expect(submissions, hasLength(1));

      await tester.ensureVisible(description);
      await tester.enterText(
        description,
        'Flood reported at the north entrance',
      );
      await tester.pump();
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      await tester.pumpAndSettle();

      expect(submissions, hasLength(2));
      expect(
        submissions[1]['clientSubmissionId'],
        isNot(submissions[0]['clientSubmissionId']),
      );
      expect(
        submissions[1]['description'],
        'Flood reported at the north entrance',
      );
      expect(find.textContaining('Waiting to Sync'), findsOneWidget);
      expect(find.text('Report Received by Server'), findsNothing);
    },
  );

  testWidgets('Quick SOS conflict shows rejection feedback', (tester) async {
    final submissions = <Map<String, dynamic>>[];
    final repo = repositoryWithResponses([(409, 'CONFLICT')], submissions);
    await tester.pumpWidget(createTestApp(reports: repo));
    await tester.pumpAndSettle();

    final sos = find.text('SOS');
    await tester.tap(sos);
    await tester.pump(kDoubleTapMinTime + const Duration(milliseconds: 1));
    await tester.tap(sos);
    await tester.pumpAndSettle();

    final banner = find.byType(SnackBar);
    expect(
      find.descendant(
        of: banner,
        matching: find.textContaining('rejected Quick SOS'),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(of: banner, matching: find.byIcon(Icons.error_outline)),
      findsOneWidget,
    );
    expect(
      find.descendant(
        of: banner,
        matching: find.textContaining('offline queue'),
      ),
      findsNothing,
    );
    expect(
      find.descendant(
        of: banner,
        matching: find.textContaining('received by server'),
      ),
      findsNothing,
    );
    expect(submissions, hasLength(1));

    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();
  });

  testWidgets('App launches with Home screen and displays safety notice', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(createTestApp());
    await tester.pumpAndSettle();

    // Verify App Title (Concept A: ResQ-Safe)
    expect(find.text('ResQ-Safe'), findsOneWidget);

    // Verify Mandatory Safety Notice (README §1.2 & §5.1)
    expect(find.text(AppConstants.emergencyServicesNotice), findsOneWidget);

    // Verify Primary CTA: SOS / Tap to report
    expect(find.text('SOS'), findsOneWidget);
    expect(find.text('Arm Quick SOS'), findsOneWidget);

    // Verify Navigation Tiles
    expect(find.text('Hazard map'), findsOneWidget);
    expect(find.text('My reports'), findsOneWidget);
    expect(find.text('Get help'), findsOneWidget);
  });

  testWidgets('Detailed report button opens the reporting form', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(createTestApp());
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Write a detailed report'));
    await tester.tap(find.text('Write a detailed report'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();

    // Verify Report Emergency screen header and fields
    expect(find.text('Report Emergency'), findsOneWidget);
    expect(find.text('1. Emergency Type *'), findsOneWidget);
    expect(find.text('2. Severity Level *'), findsOneWidget);
    expect(find.text('3. Description *'), findsOneWidget);
  });

  testWidgets(
    'Second SOS tap within five seconds submits once without opening the form',
    (WidgetTester tester) async {
      await tester.pumpWidget(createTestApp());
      await tester.pumpAndSettle();

      // Double-tap on SOS button using pointer gestures with distinct pointers
      final center = tester.getCenter(find.text('SOS'));
      final gesture1 = await tester.startGesture(center);
      await gesture1.up();
      await tester.pump(const Duration(milliseconds: 50));
      final gesture2 = await tester.startGesture(center);
      await gesture2.up();
      // Allow async createReport (400ms) & loadDashboard (200ms) to complete
      await tester.pump(const Duration(milliseconds: 800));
      await tester.pumpAndSettle();

      // Ensure detailed report screen was NOT opened
      expect(find.text('1. Emergency Type *'), findsNothing);

      // Verify Quick SOS feedback message in SnackBar
      expect(find.byType(SnackBar), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(SnackBar),
          matching: find.textContaining('Quick SOS'),
        ),
        findsOneWidget,
      );

      // Verify that the banner disappears automatically after 3-4 seconds
      await tester.pump(const Duration(seconds: 4));
      await tester.pumpAndSettle();
      expect(find.byType(SnackBar), findsNothing);
    },
  );
  testWidgets('Cancel and timeout leave Quick SOS unsent', (tester) async {
    final submissions = <Map<String, dynamic>>[];
    await tester.pumpWidget(
      createTestApp(reports: repositoryWithResponses([], submissions)),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('SOS'));
    await tester.pump();
    expect(find.text('Confirm within 5 seconds'), findsOneWidget);
    await tester.ensureVisible(find.text('Cancel SOS'));
    await tester.tap(find.text('Cancel SOS'));
    await tester.pump();
    expect(find.text('Cancel SOS'), findsNothing);
    await tester.ensureVisible(find.text('SOS'));
    await tester.tap(find.text('SOS'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 5));
    expect(find.text('Cancel SOS'), findsNothing);
    expect(submissions, isEmpty);
  });
}

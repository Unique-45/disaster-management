import 'dart:convert';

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
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/mock/mock_alert_repository.dart';
import 'package:mobile_app/mock/mock_emergency_repository.dart';
import 'package:mobile_app/mock/mock_route_repository.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:mobile_app/services/photo_service.dart';
import 'package:provider/provider.dart';

Widget createTestApp({EmergencyRepository? reports, Duration Function() Function()? sosClock, MockLocationService? location}) {
  final emergencyRepo =
      reports ?? MockEmergencyRepository(isSimulatedOnline: true);
  final alertRepo = MockAlertRepository();
  final routeRepo = MockRouteRepository();
  final assistanceRepo = MockAssistanceRepository();
  final locationService = location ?? MockLocationService();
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
          sosClock: sosClock,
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

    await tester.tap(find.text('SOS'));
    await tester.pump();
    await tester.tap(find.text('SOS · Confirm now'));
    await tester.pumpAndSettle();

    expect(find.textContaining('rejected Quick SOS'), findsOneWidget);
    expect(find.textContaining('Saved on this device'), findsNothing);
    expect(find.textContaining('received by server'), findsNothing);
    expect(submissions, hasLength(1));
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
    expect(find.text('Tap to open report'), findsOneWidget);

    // Verify Navigation Tiles
    expect(find.text('Hazard map'), findsOneWidget);
    expect(find.text('My reports'), findsOneWidget);
    expect(find.text('Get help'), findsOneWidget);
  });

  testWidgets('First SOS tap opens the editable form and prefills permitted GPS without sending', (tester) async {
    final submissions = <Map<String, dynamic>>[];
    await tester.pumpWidget(createTestApp(reports: repositoryWithResponses([], submissions)));
    await tester.pumpAndSettle();
    await tester.tap(find.text('SOS'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 150));

    expect(find.text('Report Emergency'), findsOneWidget);
    expect(find.text('1. Emergency Type *'), findsOneWidget);
    expect(find.text('SOS · Confirm now'), findsOneWidget);
    final form = tester.element(find.text('Report Emergency')).read<ReportEmergencyController>();
    expect(form.location?.source.name, 'gps');
    expect(form.location?.isCurrent, isTrue);
    expect(submissions, isEmpty);

    await tester.tap(find.text('Cancel SOS'));
    await tester.pump();
    expect(find.text('SOS · Confirm now'), findsNothing);
    expect(find.text('Report Emergency'), findsOneWidget);
    expect(submissions, isEmpty);
  });

  testWidgets('Profile SOS opens the shared form without submitting', (tester) async {
    final submissions = <Map<String, dynamic>>[];
    await tester.pumpWidget(createTestApp(reports: repositoryWithResponses([], submissions)));
    await tester.pumpAndSettle();
    final emergency = find.text('Emergency');
    final homePosition = tester.getCenter(emergency);
    await tester.tap(find.bySemanticsLabel('User profile'));
    await tester.pumpAndSettle();
    expect(find.text('My Account'), findsOneWidget);
    expect(tester.getCenter(emergency), homePosition);
    await tester.tap(emergency);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 150));
    expect(find.text('SOS · Confirm now'), findsOneWidget);
    expect(submissions, isEmpty);
  });

  testWidgets('Second SOS tap submits once even if tapped again before rebuild', (tester) async {
    final submissions = <Map<String, dynamic>>[];
    await tester.pumpWidget(createTestApp(reports: repositoryWithResponses([(409, 'CONFLICT')], submissions)));
    await tester.pumpAndSettle();
    await tester.tap(find.text('SOS'));
    await tester.pump();
    final confirm = find.text('SOS · Confirm now');
    await tester.tap(confirm);
    await tester.tap(confirm);
    await tester.pumpAndSettle();

    expect(submissions, hasLength(1));
    expect(submissions.single['reportKind'], 'QUICK_SOS');
  });

  testWidgets('Elapsed deadline rejects a tap before the visual timer catches up', (tester) async {
    final submissions = <Map<String, dynamic>>[];
    var elapsed = Duration.zero;
    await tester.pumpWidget(createTestApp(
      reports: repositoryWithResponses([], submissions),
      sosClock: () => () => elapsed,
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.text('SOS'));
    await tester.pump();
    expect(find.text('SOS · Confirm now'), findsOneWidget);
    elapsed = const Duration(seconds: 5);
    await tester.tap(find.text('SOS · Confirm now'));
    await tester.pump();
    expect(find.text('Report Emergency'), findsOneWidget);
    expect(find.text('SOS · Confirm now'), findsNothing);
    expect(submissions, isEmpty);
  });

  testWidgets('Backgrounding and leaving the form disarm the current action', (tester) async {
    final submissions = <Map<String, dynamic>>[];
    await tester.pumpWidget(createTestApp(reports: repositoryWithResponses([], submissions)));
    await tester.pumpAndSettle();
    await tester.tap(find.text('SOS'));
    await tester.pump();
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
    expect(find.text('SOS · Confirm now'), findsNothing);
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tester.tap(find.text('SOS'));
    await tester.pump();
    expect(find.text('SOS · Confirm now'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(submissions, isEmpty);
  });

  testWidgets('A stale GPS fix is omitted and only the matching committed receipt is shown', (tester) async {
    const id = 'a98198b8-6869-419c-8c27-f2a473f41893';
    final fixes = MockLocationService()..setMockLocation(LocationSnapshot(
      latitude: 19, longitude: 72, accuracyMeters: 8,
      capturedAt: DateTime.now().subtract(const Duration(minutes: 10)),
      source: LocationSource.gps, isCurrent: true,
    ));
    final submissions = <Map<String, dynamic>>[];
    final api = ApiClient(
      baseUrl: 'https://fixture.invalid',
      initialToken: 'fixture',
      client: MockClient((request) async {
        if (request.method == 'GET') {
          return http.Response('{"success":true,"data":{"items":[]}}', 200);
        }
        final payload = jsonDecode(request.body) as Map<String, dynamic>;
        submissions.add(payload);
        return http.Response(jsonEncode({'success': true, 'requestId': 'fixture-receipt', 'data': {
          'reportId': id, 'incident_id': id, 'clientSubmissionId': payload['clientSubmissionId'],
          'committed': true, 'status': 'RECEIVED', 'receivedAt': '2026-12-02T10:00:00Z',
          'duplicate': false,
        }}), 201, headers: {'x-request-id': 'fixture-receipt'});
      }),
    );
    final repo = RemoteEmergencyRepository(apiClient: api, requireAuthenticatedReceipt: true);
    await tester.pumpWidget(createTestApp(
      reports: repo,
      location: fixes,
      sosClock: () => () => Duration.zero,
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.text('SOS'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 150));
    await tester.tap(find.text('SOS · Confirm now'));
    await tester.pumpAndSettle();

    expect(submissions.single['locationSource'], 'LOCATION_UNAVAILABLE');
    expect(submissions.single['latitude'], isNull);
    expect(submissions.single['severity'], 'UNKNOWN');
    expect(find.text('Quick SOS received by server. Incident ID: $id'), findsOneWidget);
  });
}

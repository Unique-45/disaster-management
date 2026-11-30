import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:mobile_app/app.dart';
import 'package:mobile_app/core/constants/app_constants.dart';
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

Widget createTestApp() {
  final emergencyRepo = MockEmergencyRepository(isSimulatedOnline: true);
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
    expect(find.text('Tap to report'), findsOneWidget);

    // Verify Navigation Tiles
    expect(find.text('Hazard map'), findsOneWidget);
    expect(find.text('My reports'), findsOneWidget);
    expect(find.text('Get help'), findsOneWidget);
  });

  testWidgets('Single-tap on SOS navigates to Report Emergency screen', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(createTestApp());
    await tester.pumpAndSettle();

    // Single tap on SOS CTA (wait past double-tap window)
    await tester.tap(find.text('SOS'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();

    // Verify Report Emergency screen header and fields
    expect(find.text('Report Emergency'), findsOneWidget);
    expect(find.text('1. Emergency Type *'), findsOneWidget);
    expect(find.text('2. Severity Level *'), findsOneWidget);
    expect(find.text('3. Description *'), findsOneWidget);
  });

  testWidgets(
    'Double-tap on SOS triggers Quick SOS submission without opening report screen',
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
      expect(find.textContaining('Quick SOS'), findsOneWidget);

      // Verify that the banner disappears automatically after 3-4 seconds
      await tester.pump(const Duration(seconds: 4));
      await tester.pumpAndSettle();
      expect(find.byType(SnackBar), findsNothing);
    },
  );
}

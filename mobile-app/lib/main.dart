import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'app.dart';
import 'data/repositories/alert_repository.dart';
import 'data/repositories/assistance_repository.dart';
import 'data/repositories/emergency_repository.dart';
import 'data/repositories/route_repository.dart';
import 'features/alerts/alerts_controller.dart';
import 'features/assistance/assistance_controller.dart';
import 'features/home/home_controller.dart';
import 'features/incident_details/incident_details_controller.dart';
import 'features/map/map_controller.dart';
import 'features/my_reports/my_reports_controller.dart';
import 'features/nearby_incidents/nearby_incidents_controller.dart';
import 'features/report_emergency/report_emergency_controller.dart';
import 'mock/mock_alert_repository.dart';
import 'mock/mock_emergency_repository.dart';
import 'mock/mock_route_repository.dart';
import 'services/location_service.dart';
import 'services/photo_service.dart';
import 'services/speech_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  // Instantiate mock repositories & services per README §1.1 & §7.4
  final emergencyRepo = MockEmergencyRepository(isSimulatedOnline: true);
  final alertRepo = MockAlertRepository();
  final routeRepo = MockRouteRepository();
  final assistanceRepo = MockAssistanceRepository();
  final locationService = MockLocationService();
  final photoService = MockPhotoService();
  final speechService = AppSpeechService();

  runApp(
    MultiProvider(
      providers: [
        // Repositories & Services
        Provider<EmergencyRepository>.value(value: emergencyRepo),
        Provider<AlertRepository>.value(value: alertRepo),
        Provider<RouteRepository>.value(value: routeRepo),
        Provider<AssistanceRepository>.value(value: assistanceRepo),
        Provider<LocationService>.value(value: locationService),
        Provider<PhotoService>.value(value: photoService),
        Provider<SpeechService>.value(value: speechService),

        // Controllers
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
            speechService: speechService,
          ),
        ),
        ChangeNotifierProvider(
          create: (_) =>
              MyReportsController(emergencyRepository: emergencyRepo),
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
      ],
      child: const DisasterApp(),
    ),
  );
}

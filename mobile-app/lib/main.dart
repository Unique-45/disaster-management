import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'app.dart';
import 'core/config/app_config.dart';
import 'data/local/local_report_store.dart';
import 'data/remote/api_client.dart';
import 'data/remote/remote_alert_repository.dart';
import 'data/remote/remote_assistance_repository.dart';
import 'data/remote/remote_emergency_repository.dart';
import 'data/remote/remote_route_repository.dart';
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
import 'features/profile/profile_controller.dart';
import 'features/report_emergency/report_emergency_controller.dart';
import 'mock/mock_alert_repository.dart';
import 'mock/mock_emergency_repository.dart';
import 'mock/mock_route_repository.dart';
import 'services/location_service.dart';
import 'services/photo_service.dart';
import 'services/speech_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  // Load configuration: defaults to mock on Web or when USE_MOCK is set
  const bool hasMockFlag = bool.hasEnvironment('USE_MOCK');
  final bool useMock = hasMockFlag ? const bool.fromEnvironment('USE_MOCK') : kIsWeb;
  final config = AppConfig.development(useMock: useMock);

  final EmergencyRepository emergencyRepo;
  final AlertRepository alertRepo;
  final RouteRepository routeRepo;
  final AssistanceRepository assistanceRepo;

  if (config.useMockRepositories) {
    emergencyRepo = MockEmergencyRepository(isSimulatedOnline: true);
    alertRepo = MockAlertRepository();
    routeRepo = MockRouteRepository();
    assistanceRepo = MockAssistanceRepository();
  } else {
    final apiClient = ApiClient(baseUrl: config.apiBaseUrl);
    final localStore = FileReportStore.defaultStore();
    emergencyRepo = RemoteEmergencyRepository(
      apiClient: apiClient,
      localStore: localStore,
    );
    alertRepo = RemoteAlertRepository(apiClient: apiClient);
    routeRepo = RemoteRouteRepository(apiClient: apiClient);
    assistanceRepo = RemoteAssistanceRepository(apiClient: apiClient);
  }

  final LocationService locationService = config.useMockRepositories
      ? MockLocationService()
      : DeviceLocationService();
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
        ChangeNotifierProvider(
          create: (_) => ProfileController(
            emergencyRepository: emergencyRepo,
            alertRepository: alertRepo,
          ),
        ),
      ],
      child: const DisasterApp(),
    ),
  );
}

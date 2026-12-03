import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:provider/provider.dart';
import 'package:path_provider/path_provider.dart';

import 'app.dart';
import 'core/config/app_config.dart';
import 'core/theme/app_theme.dart';
import 'features/settings/citizen_session.dart';
import 'data/local/local_report_store.dart';
import 'data/local/protected_report_store.dart';
import 'data/remote/citizen_http.dart';
import 'features/settings/citizen_credential_store.dart';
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
import 'features/weather/local_conditions.dart';
import 'features/nearby/nearby_presence.dart';
import 'features/nearby/android_push.dart';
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
  if (kIsWeb) SemanticsBinding.instance.ensureSemantics();

  final config = AppConfig.development(
    useMock: const bool.fromEnvironment('USE_MOCK'),
  );
  if (config.useMockRepositories) {
    runApp(buildCitizenApp(config));
  } else {
    runApp(CitizenEntry(config: config));
  }
}

class CitizenEntry extends StatefulWidget {
  const CitizenEntry({super.key, required this.config});
  final AppConfig config;

  @override
  State<CitizenEntry> createState() => _CitizenEntryState();
}

class _CitizenEntryState extends State<CitizenEntry> {
  late final session = CitizenSession(
    ApiClient(
      baseUrl: widget.config.apiBaseUrl,
      client: citizenAuthHttpClient(),
    ),
    web: kIsWeb,
    offlineOwnerStore: CitizenCredentialStore.platform(
      '${Uri.parse(widget.config.apiBaseUrl).origin}/offline-owner',
    ),
    store: CitizenCredentialStore.platform(
      Uri.parse(widget.config.apiBaseUrl).origin,
    ),
  );
  String? activeUser;
  Future<LocalReportStore?>? storage;
  final pushNavigator = GlobalKey<NavigatorState>();
  AndroidPush? androidPush;

  @override
  void initState() {
    super.initState();
    if (AndroidPush.enabled) {
      final push = AndroidPush(session, pushNavigator);
      androidPush = push;
      session.beforeSignOut = push.signOut;
    }
    session.restore();
  }

  Future<LocalReportStore?> openStore(String userId) async {
    if (kIsWeb) return null;
    final directory = await getApplicationSupportDirectory();
    return ProtectedReportStore.open(
      directory.path,
      Uri.parse(widget.config.apiBaseUrl).origin,
      userId,
    );
  }

  @override
  void dispose() {
    androidPush?.dispose();
    session.api.dispose();
    session.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: session,
      builder: (context, _) {
        if (session.restoring) {
          return const MaterialApp(
            home: Scaffold(body: Center(child: CircularProgressIndicator())),
          );
        }
        final userId = session.userId;
        if (userId == null) {
          activeUser = null;
          storage = null;
          return MaterialApp(
            theme: AppTheme.lightTheme,
            debugShowCheckedModeBanner: false,
            home: CitizenSignIn(session: session),
          );
        }
        if (activeUser != userId) {
          activeUser = userId;
          storage = openStore(userId);
        }
        return FutureBuilder<LocalReportStore?>(
          future: storage,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const MaterialApp(
                home: Scaffold(
                  body: Center(child: CircularProgressIndicator()),
                ),
              );
            }
            return ChangeNotifierProvider<CitizenSession>.value(
              key: ValueKey(userId),
              value: session,
              child: CitizenWorkspace(
                key: ValueKey(session.sessionId),
                config: widget.config,
                session: session,
                store: snapshot.data,
                storageUnavailable: snapshot.hasError,
                navigatorKey: androidPush == null ? null : pushNavigator,
              ),
            );
          },
        );
      },
    );
  }
}

class CitizenWorkspace extends StatefulWidget {
  const CitizenWorkspace({
    super.key,
    required this.config,
    required this.session,
    this.store,
    this.storageUnavailable = false,
    this.navigatorKey,
  });
  final AppConfig config;
  final CitizenSession session;
  final LocalReportStore? store;
  final bool storageUnavailable;
  final GlobalKey<NavigatorState>? navigatorKey;

  @override
  State<CitizenWorkspace> createState() => _CitizenWorkspaceState();
}

class _CitizenWorkspaceState extends State<CitizenWorkspace> {
  late final reference = widget.session.sessionId;
  late final api = ApiClient(
    baseUrl: widget.config.apiBaseUrl,
    sessionToken: () => widget.session.sessionId == reference
        ? widget.session.api.authToken
        : null,
    renewSession: (token) => widget.session.sessionId == reference
        ? widget.session.renew(token)
        : Future.value(false),
  );
  late final widgetTree = buildCitizenApp(
    widget.config,
    apiClient: api,
    localStore: widget.store,
    offlineOnly: widget.session.offlineOnly,
    storageUnavailable: widget.storageUnavailable,
    navigatorKey: widget.navigatorKey,
  );
  @override
  void dispose() {
    api.clearAuthToken();
    api.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widgetTree;
}

Widget buildCitizenApp(
  AppConfig config, {
  ApiClient? apiClient,
  LocalReportStore? localStore,
  bool offlineOnly = false,
  bool storageUnavailable = false,
  GlobalKey<NavigatorState>? navigatorKey,
}) {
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
    final client = apiClient!;
    emergencyRepo = RemoteEmergencyRepository(
      apiClient: client,
      localStore: localStore,
      requireAuthenticatedReceipt: true,
      isOnline: !offlineOnly,
      offlineWorkspace: offlineOnly,
      autoSync: true,
    );
    alertRepo = RemoteAlertRepository(apiClient: client);
    routeRepo = RemoteRouteRepository(apiClient: client);
    assistanceRepo = RemoteAssistanceRepository(apiClient: client);
  }

  final LocationService locationService = config.useMockRepositories
      ? MockLocationService()
      : DeviceLocationService();
  final PhotoService photoService = config.useMockRepositories
      ? MockPhotoService()
      : DevicePhotoService();
  final speechService = AppSpeechService();

  return MultiProvider(
    providers: [
      if (apiClient != null) Provider<ApiClient>.value(value: apiClient),
      Provider<ProtectedReportStore?>.value(
        value: localStore is ProtectedReportStore ? localStore : null,
      ),
      // Repositories & Services
      Provider<EmergencyRepository>(
        lazy: false,
        create: (_) => emergencyRepo,
        dispose: (_, repository) {
          if (repository is RemoteEmergencyRepository) repository.dispose();
        },
      ),
      Provider<AlertRepository>.value(value: alertRepo),
      Provider<RouteRepository>.value(value: routeRepo),
      Provider<AssistanceRepository>.value(value: assistanceRepo),
      Provider<LocationService>.value(value: locationService),
      Provider<PhotoService>.value(value: photoService),
      if (apiClient != null)
        ChangeNotifierProvider(
          lazy: false,
          create: (_) => LocalConditions(apiClient)..start(locationService),
        ),
      Provider<SpeechService>.value(value: speechService),

      // Controllers
      ChangeNotifierProvider(
        create: (_) => HomeController(
          emergencyRepository: emergencyRepo,
          alertRepository: alertRepo,
          loadLegacyAlerts: apiClient == null,
          locationService: locationService,
          apiClient: apiClient,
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
          routesEnabled: config.useMockRepositories,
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
    child: apiClient != null
        ? NearbyPresence(
            child: DisasterApp(storageUnavailable: storageUnavailable, navigatorKey: navigatorKey),
          )
        : DisasterApp(
            storageUnavailable: storageUnavailable,
            navigatorKey: navigatorKey,
          ),
  );
}

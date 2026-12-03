import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'core/constants/app_constants.dart';
import 'core/theme/app_theme.dart';
import 'core/widgets/area_lookup.dart';
import 'features/alerts/alerts_screen.dart';
import 'features/alerts/area_alerts_screen.dart';
import 'features/weather/weather_screen.dart';
import 'features/weather/local_conditions.dart';
import 'features/assistance/assistance_screen.dart';
import 'features/assistance/community_screen.dart';
import 'data/remote/api_client.dart';
import 'features/home/home_screen.dart';
import 'features/incident_details/incident_details_screen.dart';
import 'features/map/map_screen.dart';
import 'features/my_reports/my_reports_screen.dart';
import 'features/nearby_incidents/nearby_incidents_screen.dart';
import 'features/nearby/nearby_inbox_screen.dart';
import 'features/profile/screens/profile_screen.dart';
import 'features/profile/screens/reward_history_screen.dart';
import 'features/profile/services/citizen_wallet.dart';
import 'features/report_emergency/report_emergency_screen.dart';
import 'features/report_emergency/ground_reports_screen.dart';
import 'features/settings/settings_screen.dart';

class DisasterApp extends StatelessWidget {
  const DisasterApp({
    super.key,
    this.storageUnavailable = false,
    this.navigatorKey,
  });
  final bool storageUnavailable;
  final GlobalKey<NavigatorState>? navigatorKey;

  @override
  Widget build(BuildContext context) {
    final api = context.read<ApiClient?>();
    final live = api != null;
    const facultyDemo = bool.fromEnvironment('RESQ_LOCAL_DEMO');
    final app = MaterialApp(
      navigatorKey: navigatorKey,
      title: AppConstants.appName,
      theme: AppTheme.lightTheme,
      debugShowCheckedModeBanner: false,
      initialRoute: '/',
      onGenerateRoute: (settings) {
        switch (settings.name) {
          case '/':
            return MaterialPageRoute(builder: (_) => const HomeScreen());
          case '/report_emergency':
            return MaterialPageRoute(
              builder: (_) => const ReportEmergencyScreen(freshDraft: true),
            );
          case '/my_reports':
            return MaterialPageRoute(builder: (_) => const MyReportsScreen());
          case '/incident_details':
            final incidentId = settings.arguments as String? ?? 'inc_1001';
            return MaterialPageRoute(
              builder: (_) => IncidentDetailsScreen(incidentId: incidentId),
            );
          case '/nearby_incidents':
            return MaterialPageRoute(
              builder: (_) => const NearbyIncidentsScreen(),
            );
          case '/map':
            return MaterialPageRoute(builder: (_) => const MapScreen());
          case '/assistance':
            return MaterialPageRoute(
              builder: (_) => live && facultyDemo
                  ? const CommunityScreen()
                  : AssistanceScreen(
                      incidentId: settings.arguments as String?,
                      connected: live,
                    ),
            );
          case '/nearby_inbox':
            final noticeId = settings.arguments;
            return MaterialPageRoute(
              builder: (_) => NearbyInboxScreen(
                linkedNoticeId: noticeId is String ? noticeId : null,
              ),
            );
          case '/ground_reports':
            return MaterialPageRoute(
              builder: (_) => const GroundReportsScreen(),
            );
          case '/area_alerts':
            final point = settings.arguments;
            return MaterialPageRoute(
              builder: (_) => AreaAlertsScreen(
                initialArea: point is AreaPoint ? point : context.read<LocalConditions?>()?.point,
              ),
            );
          case '/weather':
            final point = settings.arguments;
            return MaterialPageRoute(
              builder: (_) =>
                  WeatherScreen(initialArea: point is AreaPoint ? point : null),
            );
          case '/alerts':
            return MaterialPageRoute(builder: (_) => const AlertsScreen());
          case '/settings':
            return MaterialPageRoute(
              builder: (_) =>
                  SettingsScreen(storageUnavailable: storageUnavailable),
            );
          case '/profile':
            return MaterialPageRoute(builder: (_) => const ProfileScreen());
          case '/reward_history':
            return MaterialPageRoute(
              builder: (_) => live
                  ? const CommunityRewardsScreen()
                  : const RewardHistoryScreen(),
            );
          case '/leaderboard':
            return MaterialPageRoute(
              builder: (_) => live
                  ? const CommunityLeaderboardScreen()
                  : const RewardHistoryScreen(),
            );
          default:
            return MaterialPageRoute(builder: (_) => const HomeScreen());
        }
      },
    );
    return api == null
        ? app
        : ChangeNotifierProvider(create: (_) => CitizenWallet(api), child: app);
  }
}

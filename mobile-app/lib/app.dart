import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'core/constants/app_constants.dart';
import 'core/theme/app_theme.dart';
import 'features/alerts/alerts_screen.dart';
import 'features/alerts/area_alerts_screen.dart';
import 'features/weather/weather_screen.dart';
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
import 'features/report_emergency/report_emergency_screen.dart';
import 'features/report_emergency/ground_reports_screen.dart';
import 'features/settings/settings_screen.dart';
import 'features/settings/citizen_profile.dart';

class DisasterApp extends StatelessWidget {
  const DisasterApp({super.key, this.simulated = false, this.storageUnavailable = false});
  final bool simulated;
  final bool storageUnavailable;

  @override
  Widget build(BuildContext context) {
    final live = context.read<ApiClient?>() != null;
    const facultyDemo = bool.fromEnvironment('RESQ_LOCAL_DEMO');
    return MaterialApp(
      title: AppConstants.appName,
      theme: AppTheme.lightTheme,
      debugShowCheckedModeBanner: false,
      builder: (context, child) {
        Widget content = child ?? const SizedBox.shrink();
        if (storageUnavailable) {
          content = Column(children: [
            const Material(child: SafeArea(bottom: false, child: Text(
              'Protected storage unavailable. Offline changes cannot be saved.',
            ))),
            Expanded(child: content),
          ]);
        }
        return simulated || facultyDemo
            ? Banner(message: simulated ? 'SIMULATED' : 'LOCAL DEMO', location: BannerLocation.topStart, child: content)
            : content;
      },
      initialRoute: '/',
      onGenerateRoute: (settings) {
        switch (settings.name) {
          case '/':
            return MaterialPageRoute(builder: (_) => const HomeScreen());
          case '/report_emergency':
            return MaterialPageRoute(
              builder: (_) => const ReportEmergencyScreen(),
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
              builder: (_) =>
                  live ? const CommunityScreen() : const AssistanceScreen(),
            );
          case '/nearby_inbox':
            return MaterialPageRoute(builder: (_) => const NearbyInboxScreen());
          case '/ground_reports':
            return MaterialPageRoute(builder: (_) => const GroundReportsScreen());
          case '/area_alerts':
            return MaterialPageRoute(builder: (_) => const AreaAlertsScreen());
          case '/weather':
            return MaterialPageRoute(builder: (_) => const WeatherScreen());
          case '/alerts':
            return MaterialPageRoute(builder: (_) => const AlertsScreen());
          case '/settings':
            return MaterialPageRoute(builder: (_) => const SettingsScreen());
          case '/profile':
            return MaterialPageRoute(
              builder: (_) =>
                  live ? CitizenProfile(api: context.read<ApiClient>()) : const ProfileScreen(),
            );
          case '/reward_history':
            return MaterialPageRoute(
              builder: (_) => live
                  ? const CommunityRewardsScreen()
                  : const RewardHistoryScreen(),
            );
          default:
            return MaterialPageRoute(builder: (_) => const HomeScreen());
        }
      },
    );
  }
}

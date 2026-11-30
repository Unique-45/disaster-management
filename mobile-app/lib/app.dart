import 'package:flutter/material.dart';

import 'core/constants/app_constants.dart';
import 'core/theme/app_theme.dart';
import 'features/alerts/alerts_screen.dart';
import 'features/assistance/assistance_screen.dart';
import 'features/home/home_screen.dart';
import 'features/incident_details/incident_details_screen.dart';
import 'features/map/map_screen.dart';
import 'features/my_reports/my_reports_screen.dart';
import 'features/nearby_incidents/nearby_incidents_screen.dart';
import 'features/profile/screens/profile_screen.dart';
import 'features/profile/screens/reward_history_screen.dart';
import 'features/report_emergency/report_emergency_screen.dart';
import 'features/settings/settings_screen.dart';

class DisasterApp extends StatelessWidget {
  const DisasterApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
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
            return MaterialPageRoute(builder: (_) => const AssistanceScreen());
          case '/alerts':
            return MaterialPageRoute(builder: (_) => const AlertsScreen());
          case '/settings':
            return MaterialPageRoute(builder: (_) => const SettingsScreen());
          case '/profile':
            return MaterialPageRoute(builder: (_) => const ProfileScreen());
          case '/reward_history':
            return MaterialPageRoute(
              builder: (_) => const RewardHistoryScreen(),
            );
          default:
            return MaterialPageRoute(builder: (_) => const HomeScreen());
        }
      },
    );
  }
}

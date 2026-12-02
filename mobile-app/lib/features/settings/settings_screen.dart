import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/constants/app_constants.dart';
import '../../data/remote/api_client.dart';
import '../../core/theme/app_colors.dart';
import '../../models/sync_state.dart';
import '../home/home_controller.dart';
import 'citizen_session.dart';
import '../nearby/communication_inbox.dart';
import 'citizen_profile.dart';
import 'missing_person_exercise.dart';
import '../assistance/relief_exercises_screen.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final homeController = context.watch<HomeController>();
    final session = context.watch<CitizenSession?>();

    return Scaffold(
      appBar: AppBar(title: const Text('Settings & Permissions')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (session?.offlineOnly == true)
            ListTile(
              title: const Text('Offline workspace'),
              subtitle: const Text(
                'Backend receipt is pending until reconnection.',
              ),
              trailing: TextButton(
                onPressed: session!.reconnect,
                child: const Text('Reconnect'),
              ),
            ),
          if (session != null)
            ListTile(
              leading: const Icon(Icons.inbox_outlined),
              title: const Text('Communication inbox'),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute<void>(
                  builder: (_) => const CommunicationInbox(),
                ),
              ),
            ),
          if (session != null)
            _buildSettingTile(
              icon: Icons.logout,
              title: 'Citizen account',
              subtitle: session.email ?? '',
              trailing: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(88, 40),
                ),
                onPressed: () async {
                  final error = await session.signOut();
                  if (error != null && context.mounted) {
                    ScaffoldMessenger.of(
                      context,
                    ).showSnackBar(SnackBar(content: Text(error)));
                  }
                },
                child: const Text('Sign out'),
              ),
            ),
          if (session != null)
            ListTile(
              leading: const Icon(Icons.person_outline),
              title: const Text('Citizen profile'),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute<void>(
                  builder: (_) =>
                      CitizenProfile(api: context.read<ApiClient>()),
                ),
              ),
            ),
          if (session != null && const bool.fromEnvironment('RESQ_LOCAL_DEMO'))
            ListTile(
              leading: const Icon(Icons.person_search_outlined),
              title: const Text('Missing-person exercise'),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute<void>(
                  builder: (_) => const MissingPersonExercise(),
                ),
              ),
            ),
          if (session != null && const bool.fromEnvironment('RESQ_LOCAL_DEMO'))
            ListTile(
              leading: const Icon(Icons.inventory_2_outlined),
              title: const Text('Relief & recovery exercise'),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute<void>(
                  builder: (_) => const ReliefExercisesScreen(),
                ),
              ),
            ),
          _buildSectionHeader('Permissions & Hardware'),
          _buildSettingTile(
            icon: Icons.location_on_outlined,
            title: 'Location Services (GPS)',
            subtitle:
                'Required only when capturing emergency coordinates. Old locations are marked as last-known with age.',
            trailing: const Text(
              'Configured',
              style: TextStyle(
                color: Color(0xFF2E7D32),
                fontWeight: FontWeight.bold,
                fontSize: 12,
              ),
            ),
          ),
          _buildSettingTile(
            icon: Icons.bluetooth_outlined,
            title: 'Bluetooth Communication',
            subtitle: 'Nearby relay is unavailable in this build.',
          ),
          _buildSettingTile(
            icon: Icons.notifications_none_outlined,
            title: 'Emergency Notifications',
            subtitle: 'Live push delivery is unavailable in this build.',
          ),
          const SizedBox(height: 16),

          _buildSectionHeader('Offline Storage & Sync Status'),
          _buildSettingTile(
            icon: Icons.sync_outlined,
            title: 'Pending Sync Actions',
            subtitle:
                '${homeController.pendingSyncCount} report(s) waiting for server synchronization.',
            trailing: homeController.pendingSyncCount > 0
                ? ElevatedButton(
                    onPressed: () => homeController.syncPendingReports(),
                    style: ElevatedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      minimumSize: const Size(60, 32),
                    ),
                    child: const Text(
                      'Sync Now',
                      style: TextStyle(fontSize: 11),
                    ),
                  )
                : const Text(
                    'Up to date',
                    style: TextStyle(color: Color(0xFF2E7D32), fontSize: 12),
                  ),
          ),
          _buildSettingTile(
            icon: Icons.wifi,
            title: 'Connection Simulation',
            subtitle: homeController.isSimulationOffline
                ? 'Simulated offline'
                : 'Automatic connection checks',
            trailing: Switch(
              value: !homeController.isSimulationOffline,
              onChanged: (val) {
                homeController.setConnectivity(
                  val ? ConnectivityStatus.online : ConnectivityStatus.offline,
                );
              },
            ),
          ),
          const SizedBox(height: 16),

          _buildSectionHeader('Privacy & Disclaimer'),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.borderLight),
            ),
            child: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Privacy Policy & Data Usage',
                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                ),
                SizedBox(height: 6),
                Text(
                  '• Coordinates are only captured when you explicitly grant permission or submit a report.\n'
                  '• Personal phone numbers, auth credentials, or private identifiers are never broadcast over Bluetooth.\n'
                  '• This mobile app operates in prototype demonstration mode.',
                  style: TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),

          Center(
            child: Text(
              '${AppConstants.appName}\nVersion 1.0.0+1 • Member 1 Prototype',
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8, top: 4),
      child: Text(
        title,
        style: const TextStyle(
          fontSize: 14,
          fontWeight: FontWeight.bold,
          color: AppColors.primary,
        ),
      ),
    );
  }

  Widget _buildSettingTile({
    required IconData icon,
    required String title,
    required String subtitle,
    Widget? trailing,
  }) {
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, color: AppColors.primary, size: 24),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 14,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    subtitle,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
            if (trailing != null) ...[const SizedBox(width: 8), trailing],
          ],
        ),
      ),
    );
  }
}

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../../core/constants/app_constants.dart';
import '../../core/widgets/citizen_page.dart';
import '../../data/local/protected_report_store.dart';
import '../../data/remote/api_client.dart';
import '../../models/sync_state.dart';
import '../assistance/operational_relief_screen.dart';
import '../assistance/relief_exercises_screen.dart';
import '../home/home_controller.dart';
import '../learning/learning_screen.dart';
import '../nearby/communication_inbox.dart';
import '../polls/community_polls_screen.dart';
import 'citizen_session.dart';
import 'missing_person_exercise.dart';
import 'offline_relay_screen.dart';
import 'private_cases_screen.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key, this.storageUnavailable = false});

  final bool storageUnavailable;

  @override
  Widget build(BuildContext context) {
    final home = context.watch<HomeController>();
    final session = context.watch<CitizenSession?>();
    final store = context.read<ProtectedReportStore?>();
    final api = context.read<ApiClient?>();
    final colors = Theme.of(context).colorScheme;
    const exercises = bool.fromEnvironment('RESQ_LOCAL_DEMO');

    return CitizenScaffold(
      appBar: CitizenAppBar(title: const Text('Settings')),
      body: CitizenPage(
        children: [
          if (session != null)
            Card(
              margin: EdgeInsets.zero,
              color: colors.secondaryContainer,
              child: ListTile(
                leading: CircleAvatar(
                  foregroundColor: colors.onSecondaryContainer,
                  backgroundColor: colors.surface,
                  child: const Icon(Icons.person_outline_rounded),
                ),
                title: const Text('Citizen account'),
                subtitle: session.email == null
                    ? null
                    : Text(citizenEmailLabel(session.email)!),
              ),
            ),
          if (session != null)
            _section(context, 'Account', [
              if (api != null)
                ListTile(
                  leading: const Icon(Icons.manage_accounts_outlined),
                  title: const Text('Citizen profile'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () => Navigator.pushNamed(context, '/profile'),
                ),
              ListTile(
                leading: Icon(Icons.logout_rounded, color: colors.error),
                title: Text('Sign out', style: TextStyle(color: colors.error)),
                onTap: session.busy ? null : () => _signOut(context, session),
              ),
            ]),
          _section(context, 'Reports & connection', [
            ListTile(
              leading: const Icon(Icons.assignment_outlined),
              title: const Text('My Reports'),
              subtitle: const Text('Open your submissions and status history'),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => Navigator.pushNamed(context, '/my_reports'),
            ),
            if (session?.offlineOnly == true)
              ListTile(
                leading: const Icon(Icons.cloud_off_outlined),
                title: const Text('Offline workspace'),
                subtitle: const Text('Reconnect to confirm server receipts.'),
                trailing: TextButton(
                  onPressed: session!.reconnect,
                  child: const Text('Reconnect'),
                ),
              )
            else if (kIsWeb && api != null)
              ListTile(
                leading: const Icon(Icons.cloud_outlined),
                title: const Text('Browser reporting'),
                subtitle: const Text(
                  'A connection is required to submit reports and SOS.',
                ),
                trailing: home.isSimulationOffline
                    ? TextButton(
                        onPressed: () =>
                            home.setConnectivity(ConnectivityStatus.online),
                        child: const Text('Reconnect'),
                      )
                    : null,
              )
            else ...[
              ListTile(
                leading: const Icon(Icons.sync_outlined),
                title: const Text('Pending sync'),
                subtitle: Text(
                  storageUnavailable
                      ? 'Protected storage is unavailable. Submit while connected.'
                      : home.pendingSyncCount == 0
                      ? 'No reports waiting to sync.'
                      : '${home.pendingSyncCount} reports waiting for server receipt.',
                ),
                trailing: home.pendingSyncCount > 0 && !home.isSimulationOffline
                    ? TextButton(
                        onPressed: home.syncPendingReports,
                        child: const Text('Sync now'),
                      )
                    : null,
              ),
              if (api == null || store != null)
                SwitchListTile(
                  secondary: const Icon(Icons.wifi_off_outlined),
                  title: const Text('Simulate offline connection'),
                  value: home.isSimulationOffline,
                  onChanged: (offline) => home.setConnectivity(
                    offline
                        ? ConnectivityStatus.offline
                        : ConnectivityStatus.online,
                  ),
                ),
            ],
          ]),
          if (api != null || session != null)
            _section(context, 'Community & support', [
              if (session != null)
                _link(
                  context,
                  Icons.inbox_outlined,
                  'Communication inbox',
                  CommunicationInbox.new,
                ),
              if (api != null)
                _link(
                  context,
                  Icons.menu_book_outlined,
                  'Safety learning centre',
                  LearningScreen.new,
                ),
              if (api != null && session != null) ...[
                _link(
                  context,
                  Icons.poll_outlined,
                  'Community polls',
                  CommunityPollsScreen.new,
                ),
                _link(
                  context,
                  Icons.person_search_outlined,
                  'Missing persons',
                  exercises
                      ? MissingPersonExercise.new
                      : () => const PrivateCasesScreen(compensation: false),
                  subtitle: exercises
                      ? 'Private exercise with synthetic case details'
                      : null,
                ),
                _link(
                  context,
                  Icons.receipt_long_outlined,
                  'Damage compensation',
                  () => const PrivateCasesScreen(compensation: true),
                ),
                _link(
                  context,
                  Icons.inventory_outlined,
                  'Relief and recovery',
                  OperationalReliefScreen.new,
                ),
              ],
            ]),
          if (session != null && exercises)
            _section(context, 'Exercises', [
              _link(
                context,
                Icons.inventory_2_outlined,
                'Relief & recovery exercise',
                ReliefExercisesScreen.new,
              ),
            ]),
          _section(context, 'Device & privacy', [
            const ListTile(
              leading: Icon(Icons.location_on_outlined),
              title: Text('Location permissions'),
              subtitle: Text(
                'Choose when to share your location. Manage access in your browser or device settings.',
              ),
            ),
            if (!kIsWeb &&
                defaultTargetPlatform == TargetPlatform.android &&
                store != null &&
                api != null)
              _link(
                context,
                Icons.bluetooth_outlined,
                'Offline SOS relay',
                () => OfflineRelayScreen(store: store, api: api),
              )
            else
              const ListTile(
                leading: Icon(Icons.bluetooth_outlined),
                title: Text('Offline SOS relay'),
                subtitle: Text('Available on Android with protected storage.'),
              ),
            if (kIsWeb)
              const ListTile(
                leading: Icon(Icons.notifications_none_outlined),
                title: Text('Emergency updates'),
                subtitle: Text(
                  'Check the in-app inbox and Alerts for updates.',
                ),
              ),
            const ListTile(
              leading: Icon(Icons.lock_outline_rounded),
              title: Text('Privacy'),
              subtitle: Text(
                'Credentials and private account identifiers are excluded from Bluetooth broadcasts.',
              ),
            ),
          ]),
          Center(
            child: Text(
              AppConstants.appName,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _signOut(BuildContext context, CitizenSession session) async {
    final error = await session.signOut();
    if (error != null && context.mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(error)));
    }
  }

  Widget _link(
    BuildContext context,
    IconData icon,
    String title,
    Widget Function() page, {
    String? subtitle,
  }) {
    return ListTile(
      leading: Icon(icon),
      title: Text(title),
      subtitle: subtitle == null ? null : Text(subtitle),
      trailing: const Icon(Icons.chevron_right_rounded),
      onTap: () => Navigator.push(
        context,
        MaterialPageRoute<void>(builder: (_) => page()),
      ),
    );
  }

  Widget _section(BuildContext context, String title, List<Widget> items) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(4, 6, 4, 8),
          child: Text(title, style: Theme.of(context).textTheme.titleMedium),
        ),
        Card(
          margin: EdgeInsets.zero,
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              for (var index = 0; index < items.length; index++) ...[
                if (index > 0)
                  const Divider(height: 1, indent: 56, endIndent: 16),
                items[index],
              ],
            ],
          ),
        ),
      ],
    );
  }
}

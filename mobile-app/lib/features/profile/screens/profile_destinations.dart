import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/widgets/citizen_scaffold.dart';
import '../../../core/widgets/citizen_page.dart';
import '../../../data/remote/api_client.dart';
import '../../../services/location_service.dart';
import '../../nearby/communication_inbox.dart';
import '../../settings/citizen_sessions.dart';
import '../profile_controller.dart';

class ProfileActivity extends StatelessWidget {
  const ProfileActivity({super.key});

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(title: const Text('My Activity')),
    body: CitizenPage(
      children: [
        ListTile(
          leading: const Icon(Icons.assignment_outlined),
          title: const Text('My Reports'),
          subtitle: const Text('Submissions, delivery status and local drafts'),
          trailing: const Icon(Icons.chevron_right_rounded),
          onTap: () => Navigator.pushNamed(context, '/my_reports'),
        ),
        ListTile(
          leading: const Icon(Icons.photo_camera_outlined),
          title: const Text('Ground reports'),
          subtitle: const Text('Observation submissions and reviews'),
          trailing: const Icon(Icons.chevron_right_rounded),
          onTap: () => Navigator.pushNamed(context, '/ground_reports'),
        ),
      ],
    ),
  );
}

class ProfileNotifications extends StatelessWidget {
  const ProfileNotifications({super.key, required this.connected});
  final bool connected;

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(title: const Text('Notifications')),
    body: CitizenPage(
      children: [
        if (connected)
          ListTile(
            leading: const Icon(Icons.inbox_outlined),
            title: const Text('Communication inbox'),
            subtitle: const Text('Account, report and community updates'),
            trailing: const Icon(Icons.chevron_right_rounded),
            onTap: () => Navigator.push<void>(
              context,
              MaterialPageRoute(builder: (_) => const CommunicationInbox()),
            ),
          ),
        ListTile(
          leading: const Icon(Icons.warning_amber_rounded),
          title: const Text('Area alerts'),
          trailing: const Icon(Icons.chevron_right_rounded),
          onTap: () => Navigator.pushNamed(
            context,
            connected ? '/area_alerts' : '/alerts',
          ),
        ),
        if (connected)
          ListTile(
            leading: const Icon(Icons.notifications_active_outlined),
            title: const Text('Nearby emergency inbox'),
            trailing: const Icon(Icons.chevron_right_rounded),
            onTap: () => Navigator.pushNamed(context, '/nearby_inbox'),
          ),
      ],
    ),
  );
}

class ProfileSecurity extends StatelessWidget {
  const ProfileSecurity({super.key, required this.api});
  final ApiClient? api;

  @override
  Widget build(BuildContext context) {
    final location = context.read<LocationService?>();
    return CitizenScaffold(
      appBar: CitizenAppBar(title: const Text('Security & Privacy')),
      body: CitizenPage(
        children: [
          if (api case final ApiClient client)
            ListTile(
              leading: const Icon(Icons.devices_outlined),
              title: const Text('Active sessions'),
              subtitle: const Text('Review sign-ins and revoke other sessions'),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => Navigator.push<void>(
                context,
                MaterialPageRoute(builder: (_) => CitizenSessions(api: client)),
              ),
            ),
          ListTile(
            leading: const Icon(Icons.location_on_outlined),
            title: const Text('Location permissions'),
            subtitle: const Text(
              'Manage access in your device or browser settings.',
            ),
            onTap: location == null
                ? null
                : () async {
                    final opened = await location.openAppSettings();
                    if (!opened && context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Open your device or browser settings to change access.',
                          ),
                        ),
                      );
                    }
                  },
          ),
          if (api != null)
            ListTile(
              leading: const Icon(Icons.visibility_outlined),
              title: const Text('Leaderboard visibility'),
              subtitle: const Text('Manage sharing under a generated alias'),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => Navigator.pushNamed(context, '/leaderboard'),
            ),
        ],
      ),
    );
  }
}

class SimulationAccount extends StatefulWidget {
  const SimulationAccount({super.key, required this.controller});
  final ProfileController controller;

  @override
  State<SimulationAccount> createState() => _SimulationAccountState();
}

class _SimulationAccountState extends State<SimulationAccount> {
  late final _name = TextEditingController(
    text: widget.controller.userProfile.fullName,
  );

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(title: const Text('My Account')),
    body: CitizenPage(
      children: [
        const Text('Simulation account'),
        TextField(
          controller: _name,
          maxLength: 60,
          decoration: const InputDecoration(labelText: 'Display name'),
        ),
        FilledButton(
          onPressed: () async {
            final name = _name.text.trim();
            if (name.isEmpty) return;
            await widget.controller.updateProfile(fullName: name);
            if (context.mounted) Navigator.pop(context);
          },
          child: const Text('Save display name'),
        ),
      ],
    ),
  );
}

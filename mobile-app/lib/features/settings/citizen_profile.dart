import 'package:flutter/material.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../../core/widgets/citizen_page.dart';
import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';
import 'citizen_session.dart';
import 'citizen_sessions.dart';

class CitizenProfile extends StatefulWidget {
  const CitizenProfile({super.key, required this.api});
  final ApiClient api;

  @override
  State<CitizenProfile> createState() => _CitizenProfileState();
}

class _CitizenProfileState extends State<CitizenProfile> {
  final name = TextEditingController();
  bool busy = false;
  String? mailbox;
  String message = '';

  @override
  void initState() {
    super.initState();
    loadOrSave(save: false);
  }

  @override
  void dispose() {
    name.dispose();
    super.dispose();
  }

  Future<void> loadOrSave({required bool save}) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = '';
    });
    try {
      const path = '/api/v1/auth/profile';
      final displayName = name.text.trim();
      final response = save
          ? await widget.api.patch(
              path,
              body: {'displayName': displayName.isEmpty ? null : displayName},
            )
          : await widget.api.get(path);
      if (!mounted) return;
      final data = response['data'];
      if (response['success'] != true ||
          data is! Map ||
          !data.containsKey('displayName') ||
          (!save && data['emailVerified'] != true)) {
        throw const NetworkException(
          'The citizen profile could not be confirmed.',
        );
      }
      name.text = data['displayName'] as String? ?? '';
      if (save) {
        message = 'Display name saved.';
      } else {
        mailbox = data['maskedEmail'] as String?;
      }
    } on AppException catch (error) {
      if (mounted) message = error.message;
    } catch (_) {
      if (mounted) message = 'Profile service unavailable.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(title: const Text('My Account')),
    body: CitizenPage(
      children: [
        Card(
          margin: EdgeInsets.zero,
          color: const Color(0xFFE6F0FF),
          child: ListTile(
            leading: const CircleAvatar(
              child: Icon(Icons.person_outline_rounded),
            ),
            title: const Text('Citizen account'),
            subtitle: Text(
              mailbox == null
                  ? 'Account details'
                  : 'Verified email · ${citizenEmailLabel(mailbox)}',
            ),
          ),
        ),
        if (mailbox != null)
          Card(
            margin: EdgeInsets.zero,
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Profile details',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: name,
                    enabled: !busy,
                    maxLength: 60,
                    decoration: const InputDecoration(
                      labelText: 'Display name',
                    ),
                  ),
                  FilledButton(
                    onPressed: busy ? null : () => loadOrSave(save: true),
                    child: const Text('Save display name'),
                  ),
                ],
              ),
            ),
          )
        else if (!busy)
          OutlinedButton(
            onPressed: () => loadOrSave(save: false),
            child: const Text('Retry profile'),
          ),
        if (busy) const LinearProgressIndicator(),
        if (message.isNotEmpty)
          Semantics(
            liveRegion: true,
            child: Card(
              margin: EdgeInsets.zero,
              child: ListTile(
                leading: const Icon(Icons.info_outline),
                title: Text(message),
              ),
            ),
          ),
        Card(
          margin: EdgeInsets.zero,
          child: ListTile(
            leading: const Icon(Icons.devices_outlined),
            title: const Text('Active sessions'),
            subtitle: const Text('Review devices signed in to this account'),
            trailing: const Icon(Icons.chevron_right_rounded),
            onTap: () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (_) => CitizenSessions(api: widget.api),
              ),
            ),
          ),
        ),
      ],
    ),
  );
}

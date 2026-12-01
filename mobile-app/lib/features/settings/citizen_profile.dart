import 'package:flutter/material.dart';

import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';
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
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Citizen profile')),
    body: ListView(
      padding: const EdgeInsets.all(24),
      children: [
        if (mailbox != null) ...[
          Text('Verified email · $mailbox'),
          TextField(
            controller: name,
            enabled: !busy,
            maxLength: 60,
            decoration: const InputDecoration(labelText: 'Display name'),
          ),
          FilledButton(
            onPressed: busy ? null : () => loadOrSave(save: true),
            child: const Text('Save display name'),
          ),
        ] else if (!busy)
          OutlinedButton(
            onPressed: () => loadOrSave(save: false),
            child: const Text('Retry profile'),
          ),
        OutlinedButton(
          onPressed: () => Navigator.push(
            context,
            MaterialPageRoute<void>(
              builder: (_) => CitizenSessions(api: widget.api),
            ),
          ),
          child: const Text('Active sessions'),
        ),
        if (busy) const LinearProgressIndicator(),
        if (message.isNotEmpty)
          Semantics(liveRegion: true, child: Text(message)),
      ],
    ),
  );
}

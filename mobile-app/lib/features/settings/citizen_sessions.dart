import 'package:flutter/material.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';

typedef _CitizenSessionInfo = ({String id, DateTime createdAt, bool current});

class CitizenSessions extends StatefulWidget {
  const CitizenSessions({super.key, required this.api});
  final ApiClient api;

  @override
  State<CitizenSessions> createState() => _CitizenSessionsState();
}

class _CitizenSessionsState extends State<CitizenSessions> {
  static const path = '/api/v1/auth/sessions';
  List<_CitizenSessionInfo>? sessions;
  bool busy = false;
  String message = '';

  @override
  void initState() {
    super.initState();
    refresh();
  }

  Future<void> refresh({String? revokeId}) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = '';
    });
    bool revoked = false;
    try {
      if (revokeId != null) {
        final response = await widget.api.post('$path/$revokeId/revoke');
        final data = response['data'];
        if (response['success'] != true ||
            data is! Map ||
            data['revoked'] != true) {
          throw const NetworkException('Revocation could not be confirmed.');
        }
        revoked = true;
      }
      final response = await widget.api.get(path);
      final data = response['data'];
      if (response['success'] != true ||
          data is! Map ||
          data['items'] is! List) {
        throw const NetworkException('Active sessions could not be confirmed.');
      }
      final items = (data['items'] as List)
          .map(
            (item) => (
              id: item['id'] as String,
              createdAt: DateTime.parse(item['createdAt'] as String).toLocal(),
              current: item['current'] as bool,
            ),
          )
          .toList();
      if (!mounted) return;
      sessions = items;
      if (revoked) message = 'Other session signed out.';
    } on AppException catch (error) {
      sessions = null;
      message = revoked
          ? 'Session signed out. Refresh to see active sessions.'
          : error.message;
    } catch (_) {
      sessions = null;
      message = 'Active sessions are temporarily unavailable.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final format = MaterialLocalizations.of(context);
    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: const Text('Active sessions'),
        actions: [
          IconButton(
            tooltip: 'Refresh sessions',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: busy ? null : refresh,
          ),
        ],
      ),
      body: ListView(
        padding: CitizenScaffold.pageInsets,
        children: [
          if (busy) const LinearProgressIndicator(),
          for (final session in sessions ?? <_CitizenSessionInfo>[])
            ListTile(
              title: Text(session.current ? 'This session' : 'Other session'),
              subtitle: Text(
                'Signed in ${format.formatShortDate(session.createdAt)} at ${format.formatTimeOfDay(TimeOfDay.fromDateTime(session.createdAt))}',
              ),
              trailing: session.current
                  ? null
                  : TextButton(
                      onPressed: busy
                          ? null
                          : () => refresh(revokeId: session.id),
                      child: const Text('Sign out'),
                    ),
            ),
          if (sessions?.isEmpty == true) const Text('No active sessions.'),
          if (message.isNotEmpty)
            Semantics(liveRegion: true, child: Text(message)),
        ],
      ),
    );
  }
}

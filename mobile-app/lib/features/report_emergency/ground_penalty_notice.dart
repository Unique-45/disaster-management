import 'package:flutter/material.dart';

import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';

class GroundPenaltyNotice extends StatefulWidget {
  const GroundPenaltyNotice({
    super.key,
    required this.api,
    required this.reportId,
  });

  final ApiClient api;
  final String reportId;

  @override
  State<GroundPenaltyNotice> createState() => _GroundPenaltyNoticeState();
}

class _GroundPenaltyNoticeState extends State<GroundPenaltyNotice> {
  final reason = TextEditingController();
  late Future<Map<String, dynamic>> details;
  bool busy = false;
  String? error;

  String get path => '/api/v1/ground-reports/${widget.reportId}/penalty';

  Future<Map<String, dynamic>> load() async =>
      ((await widget.api.get(path))['data'] as Map).cast<String, dynamic>();

  @override
  void initState() {
    super.initState();
    details = load();
  }

  @override
  void dispose() {
    reason.dispose();
    super.dispose();
  }

  Future<void> send(String action) async {
    if (busy) return;
    final note = reason.text.trim();
    if (action == 'APPEAL' && note.length < 5) {
      setState(
        () =>
            error = 'Enter your reason and any supporting evidence references.',
      );
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final response = await widget.api.post(
        path,
        body: {'action': action, if (action == 'APPEAL') 'reason': note},
      );
      final data = (response['data'] as Map).cast<String, dynamic>();
      if (mounted) setState(() => details = Future.value(data));
    } catch (failure) {
      if (mounted) {
        setState(
          () => error = failure is AppException
              ? failure.message
              : 'The case action could not be confirmed.',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('False-report notice and appeal'),
    actions: [
      TextButton(
        onPressed: busy ? null : () => Navigator.pop(context),
        child: const Text('Close'),
      ),
    ],
    content: FutureBuilder<Map<String, dynamic>>(
      future: details,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return const Text('Penalty case information unavailable.');
        }
        if (!snapshot.hasData) return const LinearProgressIndicator();
        final record = snapshot.data!['case'] as Map?;
        if (record == null) {
          return const Text(
            'No penalty case has been recorded for this report.',
          );
        }
        return SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                "Case ${record['id']} · ${record['status'].toString().toLowerCase().replaceAll('_', ' ')}",
              ),
              Text(
                "Proposed deduction ${record['points']} points · Policy ${record['policy']['version']}",
              ),
              Text("${record['noticeReason']}"),
              Text("Evidence ${record['evidenceRef']}"),
              if (record['appealDeadline'] is String)
                Text(
                  "Appeal deadline ${DateTime.parse(record['appealDeadline'] as String).toLocal()}",
                ),
              for (final event in (record['events'] as List))
                Text(
                  "${event['action'].toString().toLowerCase().replaceAll('_', ' ')} · ${event['createdAt']} ${event['reason'] ?? ''}",
                ),
              for (final entry in (record['entries'] as List))
                Text("Transaction ${entry['id']} · ${entry['points']} points"),
              if (error != null) Text(error!),
              if (record['status'] == 'NOTICE_PENDING') ...[
                const Text(
                  'Acknowledge this notice to open your opportunity to respond and appeal.',
                ),
                FilledButton(
                  onPressed: busy ? null : () => send('ACKNOWLEDGE_NOTICE'),
                  child: const Text('Acknowledge notice'),
                ),
              ],
              if (record['status'] == 'RESPONSE_OPEN') ...[
                const Text(
                  'An independent reviewer decides an appeal before a deduction can be finalized.',
                ),
                TextField(
                  controller: reason,
                  maxLength: 500,
                  decoration: const InputDecoration(
                    labelText: 'Appeal reason and evidence references',
                  ),
                ),
                FilledButton(
                  onPressed: busy ? null : () => send('APPEAL'),
                  child: const Text('Submit appeal'),
                ),
              ],
            ],
          ),
        );
      },
    ),
  );
}

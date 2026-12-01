import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../data/local/protected_report_store.dart';
import '../../data/remote/api_client.dart';
import '../../data/remote/remote_emergency_repository.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../core/errors/app_exception.dart';
import '../report_emergency/ground_reports_screen.dart';

class CommunicationInbox extends StatefulWidget {
  const CommunicationInbox({super.key});
  @override
  State<CommunicationInbox> createState() => _CommunicationInboxState();
}

class _CommunicationInboxState extends State<CommunicationInbox> {
  static const path = '/api/v1/notifications';
  List<dynamic> items = [];
  List<Map<String, Object?>> actions = [];
  String? next;
  bool loadedOlder = false;
  String status = 'Connecting';
  bool busy = false;
  Timer? timer;
  @override
  void initState() {
    super.initState();
    refresh();
    timer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (mounted &&
          ModalRoute.of(context)?.isCurrent == true &&
          WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed) {
        refresh();
      }
    });
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  Future<void> refresh({bool older = false}) async {
    if (busy || (older && next == null)) return;
    busy = true;
    final store = context.read<ProtectedReportStore?>();
    try {
      final api = context.read<ApiClient>();
      actions = await store?.actions() ?? [];
      if (!mounted) return;
      final response = await api.get(
        path,
        queryParams: older && next != null ? {'before': next!} : null,
      );
      final data = response['data'] as Map;
      final rows = data['items'] as List;
      if (!mounted) return;
      final cursor = data['nextCursor'] as String?;
      if (older) {
        items = {
          for (final item in [...items, ...rows]) item['id']: item,
        }.values.toList();
        next = cursor;
        loadedOlder = true;
      } else if (loadedOlder && rows.isNotEmpty) {
        final latestIds = rows.map((item) => item['id']).toSet();
        final overlaps = items.any((item) => latestIds.contains(item['id']));
        items = overlaps
            ? [
                ...rows,
                ...items.where((item) => !latestIds.contains(item['id'])),
              ]
            : rows;
        if (!overlaps) {
          next = cursor;
          loadedOlder = false;
        }
      } else {
        items = rows;
        next = cursor;
        loadedOlder = false;
      }
      status = 'Connected';
      if (!older) await store?.cacheInbox(rows);
    } catch (error) {
      if (!mounted) return;
      final denied =
          error is ServerException && [401, 403].contains(error.statusCode);
      items = denied ? [] : await store?.cachedInbox() ?? [];
      next = null;
      loadedOlder = false;
      status = items.isEmpty
          ? 'Inbox unavailable'
          : 'Offline · showing saved notification history';
    } finally {
      busy = false;
      if (mounted) setState(() {});
    }
  }

  Future<void> acknowledge(String id, String action) async {
    try {
      await context.read<ApiClient>().post('$path/$id/$action');
      if (mounted) await refresh();
    } catch (_) {
      if (mounted) {
        setState(() => status = 'Update unconfirmed. Refresh to check.');
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Communication inbox')),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(status),
        OutlinedButton(onPressed: refresh, child: const Text('Refresh inbox')),
        if (items.isEmpty && status == 'Connected')
          const Text('No notifications yet.'),
        for (final item in items)
          ListTile(
            title: Text(
              "${item['synthetic'] == true ? 'Exercise · ' : ''}${item['kind']}"
                  .replaceAll('_', ' '),
            ),
            subtitle: Text("${item['state']} · ${item['eventAt']}"),
            onTap: status == 'Connected'
                ? () => acknowledge(item['id'], 'open')
                : null,
            trailing:
                status == 'Connected' &&
                    ['INBOX_AVAILABLE', 'READ'].contains(item['state'])
                ? TextButton(
                    onPressed: () => acknowledge(item['id'], 'acknowledge'),
                    child: const Text('Acknowledge'),
                  )
                : null,
          ),
        if (next != null)
          TextButton(
            onPressed: () => refresh(older: true),
            child: const Text('Older notifications'),
          ),
        if (actions.isNotEmpty) const Text('Pending submissions'),
        for (final row in actions)
          ListTile(
            title: Text("${row['kind']} · ${row['state']}"),
            subtitle: Text(
              row['failedPhoto'] != null
                  ? "Photograph ${row['failedPhoto']} failed validation. All photos are saved."
                  : row['failureStatus'] == 409
                  ? 'Submission conflict. Original data retained.'
                  : row['state'] == 'REVIEW_REQUIRED' ||
                        (row['tries'] as int) >= 10
                  ? "Upload needs attention · Attempts: ${row['tries']}"
                  : (row['tries'] as int) == 0
                  ? 'Waiting for connection'
                  : "Upload unconfirmed · Attempts: ${row['tries']}",
            ),
            trailing: TextButton(
              onPressed: () async {
                final store = context.read<ProtectedReportStore?>()!;
                if (row['kind'] == 'GROUND' &&
                    [400, 413, 422].contains(row['failureStatus'])) {
                  final body = await store.decode(row);
                  if (!context.mounted) return;
                  await Navigator.push(
                    context,
                    MaterialPageRoute<void>(
                      builder: (_) =>
                          GroundReportsScreen(rejectedSubmission: body),
                    ),
                  );
                  if (mounted) await refresh();
                  return;
                }
                final repo =
                    context.read<EmergencyRepository>()
                        as RemoteEmergencyRepository;
                await store.db.update(
                  'items',
                  {'state': 'PENDING', 'tries': 0, 'nextAt': 0},
                  where: 'id=?',
                  whereArgs: [row['id']],
                );
                await repo.syncPendingReports();
                if (mounted) await refresh();
              },
              child: Text(
                row['kind'] == 'GROUND' &&
                        [400, 413, 422].contains(row['failureStatus'])
                    ? 'Correct report'
                    : 'Retry original',
              ),
            ),
          ),
      ],
    ),
  );
}

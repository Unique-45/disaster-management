import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/utils/date_time_utils.dart';
import '../../data/remote/api_client.dart';
import '../alerts/alert_failure.dart';
import '../assistance/community_screen.dart';

class NearbyInboxScreen extends StatefulWidget {
  const NearbyInboxScreen({super.key});

  @override
  State<NearbyInboxScreen> createState() => _NearbyInboxScreenState();
}

class _NearbyInboxScreenState extends State<NearbyInboxScreen> {
  static const _path = '/api/v1/nearby/inbox';
  List<Map<String, dynamic>>? _items;
  Timer? _timer;
  String? _error;
  bool _loading = false;
  bool _updating = false;

  @override
  void initState() {
    super.initState();
    _load();
    _timer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed &&
          ModalRoute.of(context)?.isCurrent == true) {
        _load();
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    if (_loading || !mounted) return;
    setState(() => _loading = true);
    try {
      final result = await context.read<ApiClient>().get(_path);
      final items = (result['data'] as Map?)?['items'];
      if (result['success'] != true || items is! List) {
        throw const FormatException('Invalid inbox');
      }
      final parsed = items.cast<Map<String, dynamic>>().toList(growable: false);
      if (mounted) {
        setState(() {
          _items = parsed;
          _error = null;
        });
      }
    } catch (error) {
      if (!mounted) return;
      setState(() {
        if (isAlertAccessFailure(error)) _items = null;
        _error = _items?.isNotEmpty == true
            ? 'Could not refresh. Showing saved inbox entries.'
            : 'Nearby emergency inbox is unavailable.';
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _open(Map<String, dynamic> item) async {
    if (_updating) return;
    final api = context.read<ApiClient>();
    final id = item['id'];
    setState(() => _updating = true);
    try {
      await api.patch('$_path/$id/open');
      if (!mounted) return;
      final response = await showDialog<String>(
        context: context,
        builder: (context) {
          final status = item['response'];
          final active =
              item['active'] == true &&
              DateTime.tryParse(
                    item['expiresAt']?.toString() ?? '',
                  )?.isAfter(DateTime.now()) ==
                  true;
          return AlertDialog(
            title: Text(_title(item)),
            content: SingleChildScrollView(
              child: Text(
                [
                  _summary(item),
                  'Professional rescue teams handle emergency response. Stay out of unsafe areas and follow authority instructions.',
                  if (!active)
                    'This emergency has closed or the request has expired.',
                  if (active)
                    'Offer only low-risk help from a safe place. An offer does not create a rescue assignment.',
                ].join('\n\n'),
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Close'),
              ),
              if (active && status == 'OFFERED')
                TextButton(
                  onPressed: () => Navigator.pop(context, 'LISTING'),
                  child: const Text('Create assistance offer'),
                ),
              if (active && status == 'OFFERED')
                TextButton(
                  onPressed: () => Navigator.pop(context, 'WITHDRAWN'),
                  child: const Text('Withdraw offer'),
                ),
              if (active && (status == 'NONE' || status == 'WITHDRAWN'))
                TextButton(
                  onPressed: () => Navigator.pop(context, 'DECLINED'),
                  child: const Text('I cannot help'),
                ),
              if (active && status != 'OFFERED')
                FilledButton(
                  onPressed: () => Navigator.pop(context, 'OFFERED'),
                  child: const Text('I want to help'),
                ),
            ],
          );
        },
      );
      if (response == 'LISTING' && mounted) {
        await Navigator.push<bool>(
          context,
          MaterialPageRoute(
            builder: (_) => CommunityListingScreen(
              api: api,
              nearbyNotificationId: id as String,
            ),
          ),
        );
      } else if (response != null) {
        await api.patch('$_path/$id/response', body: {'response': response});
      }
      await _load();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Could not confirm the update. Refresh the inbox and try again.',
            ),
          ),
        );
      }
      await _load();
    } finally {
      if (mounted) setState(() => _updating = false);
    }
  }

  String _title(Map<String, dynamic> item) => item['reportKind'] == 'QUICK_SOS'
      ? 'Nearby Quick SOS'
      : 'Nearby emergency report';

  String _summary(Map<String, dynamic> item) {
    final location = item['distanceBand'] == 'WITHIN_1_KM'
        ? 'Within 1 km'
        : 'Within 5 km';
    final verified = item['authorityVerified'] == true
        ? 'Authority verified'
        : 'Unverified report';
    return "${item['incidentType']} · ${item['severity']} · $location · $verified";
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Nearby emergency inbox'),
      actions: [
        IconButton(
          tooltip: 'Refresh nearby inbox',
          onPressed: _loading ? null : _load,
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text(
          'Nearby events appear in this inbox when your device can share a recent location.',
        ),
        if (_loading) const LinearProgressIndicator(),
        if (_error case final error?)
          Semantics(liveRegion: true, child: Text(error)),
        if (_error == null && _items?.isEmpty == true)
          const Text(
            'No nearby emergency notifications have reached this inbox.',
          ),
        for (final item in _items ?? const <Map<String, dynamic>>[])
          Card(
            child: ListTile(
              key: ValueKey(item['id']),
              leading: Icon(
                item['openedAt'] == null
                    ? Icons.mark_email_unread
                    : Icons.drafts_outlined,
              ),
              title: Text(_title(item)),
              subtitle: Text(
                [
                  _summary(item),
                  DateTimeUtils.formatForDisplay(
                    DateTime.tryParse(item['createdAt']?.toString() ?? ''),
                  ),
                  if (item['active'] != true) 'Closed',
                  if (item['active'] == true && item['response'] != 'NONE')
                    'Response · ${item['response']}',
                ].join('\n'),
              ),
              onTap: _updating ? null : () => _open(item),
            ),
          ),
      ],
    ),
  );
}

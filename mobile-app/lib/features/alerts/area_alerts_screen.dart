import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/utils/date_time_utils.dart';
import '../../data/remote/api_client.dart';
import '../../models/location_snapshot.dart';
import '../../services/location_service.dart';
import 'alert_failure.dart';

class AreaAlertsScreen extends StatefulWidget {
  const AreaAlertsScreen({super.key});

  @override
  State<AreaAlertsScreen> createState() => _AreaAlertsScreenState();
}

class _AreaAlertsScreenState extends State<AreaAlertsScreen> {
  LocationSnapshot? _location;
  List<Map<String, dynamic>>? _items;
  String? _notice;
  DateTime? _lastChecked;
  bool _busy = false;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    _poll = Timer.periodic(const Duration(seconds: 30), (_) {
      if (_location != null &&
          WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed &&
          ModalRoute.of(context)?.isCurrent == true) {
        _load();
      }
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  bool get _hasRecentLocation {
    final fix = _location;
    if (fix == null) return false;
    final age = DateTime.now().difference(fix.capturedAt);
    return !age.isNegative && age <= const Duration(minutes: 5);
  }

  Future<void> _locate() async {
    if (_busy) return;
    final service = context.read<LocationService>();
    setState(() {
      _busy = true;
      _location = null;
      _notice = null;
      _items = null;
      _lastChecked = null;
    });
    try {
      var permission = await service.checkPermission();
      if (permission == LocationPermissionStatus.denied ||
          permission == LocationPermissionStatus.unavailable) {
        permission = await service.requestPermission();
      }
      if (!mounted) return;
      if (permission != LocationPermissionStatus.granted) {
        setState(
          () => _notice =
              '${permission.userLabel}. Area alerts require a current location.',
        );
        return;
      }
      final fix = await service.getCurrentLocation(
        timeout: const Duration(seconds: 6),
      );
      if (!mounted) return;
      if (fix == null || !fix.isCurrent || fix.source != LocationSource.gps) {
        setState(() => _notice = 'A current location is unavailable.');
        return;
      }
      _location = fix;
    } catch (_) {
      if (mounted) {
        setState(() => _notice = 'A current location is unavailable.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    if (mounted && _location != null) await _load();
  }

  Future<void> _load() async {
    if (_busy) return;
    final location = _location;
    if (location == null || !_hasRecentLocation) {
      setState(() {
        _location = null;
        _items = null;
        _lastChecked = null;
        _notice = 'Update your location to check which alerts apply.';
      });
      return;
    }

    setState(() => _busy = true);
    try {
      final result = await context.read<ApiClient>().post(
        '/api/v1/disaster-alerts/feed',
        body: {'latitude': location.latitude, 'longitude': location.longitude},
      );
      final data = result['data'];
      if (result['success'] != true ||
          data is! Map<String, dynamic> ||
          data['items'] is! List) {
        throw const FormatException('Invalid disaster alert feed');
      }
      final items = (data['items'] as List<dynamic>)
          .map((entry) {
            if (entry is! Map<String, dynamic> ||
                !const {
                  'PUBLISHED',
                  'RESOLVED',
                  'CANCELLED',
                  'EXPIRED',
                }.contains(entry['status']) ||
                !const {
                  'DEMO',
                  'PLATFORM_AUTHORITY',
                }.contains(entry['sourceKind']) ||
                !const [
                  'id',
                  'title',
                  'description',
                  'severity',
                  'area',
                  'source',
                  'type',
                ].every((key) => entry[key] is String) ||
                _date(entry['publishedAt']) == null ||
                _date(entry['expiresAt']) == null) {
              throw const FormatException('Invalid disaster alert');
            }
            return entry;
          })
          .toList(growable: false);
      if (!mounted) return;
      setState(() {
        _items = items;
        _lastChecked = DateTime.now();
        _notice = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        if (isAlertAccessFailure(error)) {
          _items = null;
          _lastChecked = null;
        }
        _notice = [
          alertFailureMessage(error),
          if (_items?.isNotEmpty == true) 'Showing saved alerts.',
        ].join(' ');
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  DateTime? _date(Object? value) =>
      value is String ? DateTime.tryParse(value) : null;

  String _status(Map<String, dynamic> entry) {
    final expiry = _date(entry['expiresAt']);
    if (entry['status'] == 'PUBLISHED' &&
        expiry != null &&
        !DateTime.now().isBefore(expiry)) {
      return 'EXPIRED';
    }
    return entry['status'] as String;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Area disaster alerts'),
        actions: [
          IconButton(
            tooltip: 'Refresh area alerts',
            onPressed: _busy || _location == null ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text(
            'Check alerts published by ResQ-Safe 360 for your area. Your location is used to match the affected area.',
          ),
          OutlinedButton.icon(
            onPressed: _busy ? null : _locate,
            icon: const Icon(Icons.my_location),
            label: Text(
              _location == null ? 'Use current location' : 'Update location',
            ),
          ),
          if (_busy) const LinearProgressIndicator(),
          if (_notice != null)
            Semantics(liveRegion: true, child: Text(_notice!)),
          if (_lastChecked != null)
            Text(
              'Last checked · ${DateTimeUtils.formatForDisplay(_lastChecked)}',
            ),
          if (_notice == null && _items?.isEmpty == true)
            const Text('The feed returned no alerts for this area.'),
          for (final item in _items ?? const <Map<String, dynamic>>[])
            Card(
              key: ValueKey(item['id']),
              child: ListTile(
                title: Text(item['title'] as String),
                subtitle: Text(
                  '${item['sourceKind'] == 'DEMO' ? 'Demo · ' : ''}'
                  '${item['type']} · ${item['severity']} · ${_status(item)}\n'
                  '${item['area']} · Published ${DateTimeUtils.formatForDisplay(_date(item['publishedAt']))}',
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => showDialog<void>(
                  context: context,
                  builder: (context) => AlertDialog(
                    title: Text(item['title'] as String),
                    content: SingleChildScrollView(
                      child: Text(
                        [
                          item['source'] as String,
                          '${item['type']} · ${item['severity']} · ${_status(item)}',
                          item['area'] as String,
                          item['description'] as String,
                          'Published ${DateTimeUtils.formatForDisplay(_date(item['publishedAt']))}',
                          'Expires ${DateTimeUtils.formatForDisplay(_date(item['expiresAt']))}',
                        ].join('\n\n'),
                      ),
                    ),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(context),
                        child: const Text('Close'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

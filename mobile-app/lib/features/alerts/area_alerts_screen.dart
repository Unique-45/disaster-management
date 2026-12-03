import 'dart:async';

import '../../core/widgets/citizen_scaffold.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/area_lookup.dart';
import '../../core/widgets/citizen_page.dart';
import '../../data/remote/api_client.dart';
import '../../models/location_snapshot.dart';
import '../../services/location_service.dart';
import 'alert_failure.dart';
import 'published_alerts.dart';
import '../weather/local_conditions.dart';
import '../weather/local_conditions_cards.dart';

class AreaAlertsScreen extends StatefulWidget {
  const AreaAlertsScreen({super.key, this.initialArea});

  final AreaPoint? initialArea;

  @override
  State<AreaAlertsScreen> createState() => _AreaAlertsScreenState();
}

class _AreaAlertsScreenState extends State<AreaAlertsScreen> {
  DateTime? _gpsCapturedAt;
  AreaPoint? _standalonePoint;
  LocalConditions? _shared;
  AreaPoint? get _point => _shared?.point ?? _standalonePoint;
  List<Map<String, dynamic>>? _items;
  String? _notice;
  DateTime? _lastChecked;
  bool _busy = false;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    _shared = context.read<LocalConditions?>();
    if (widget.initialArea case final point?) {
      if (_shared == null) _standalonePoint = point;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        final shared = _shared;
        if (shared == null) {
          unawaited(_load());
        } else if (LocalConditions.roundArea(point) != shared.point) {
          unawaited(shared.select(point, 'Selected alert area'));
        }
      });
    }
    _poll = Timer.periodic(const Duration(seconds: 30), (_) {
      if (_shared == null &&
          _point != null &&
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

  bool get _hasUsableArea {
    if (_point == null) return false;
    final capturedAt = _gpsCapturedAt;
    if (capturedAt == null) return true;
    final age = DateTime.now().difference(capturedAt);
    return !age.isNegative && age <= const Duration(minutes: 5);
  }

  Future<void> _locate() async {
    if (_busy) return;
    final service = context.read<LocationService>();
    setState(() {
      _busy = true;
      _notice = null;
    });
    AreaPoint? located;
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
              '${permission.userLabel}. Enter coordinates to check another area.',
        );
        return;
      }
      final fix = await service.getCurrentLocation(
        timeout: const Duration(seconds: 6),
      );
      if (!mounted) return;
      if (fix == null || !fix.isCurrent || fix.source != LocationSource.gps) {
        setState(
          () => _notice =
              'Current location unavailable. Enter coordinates to choose an area.',
        );
        return;
      }
      located = (latitude: fix.latitude, longitude: fix.longitude);
      _gpsCapturedAt = fix.capturedAt;
    } catch (_) {
      if (mounted) {
        setState(
          () => _notice =
              'Current location unavailable. Enter coordinates to choose an area.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    if (!mounted || located == null) return;
    if (_shared case final shared?) {
      await shared.select(
        located,
        'Near device location',
        forgetSavedArea: true,
      );
    } else {
      setState(() {
        _standalonePoint = located;
        _items = null;
        _lastChecked = null;
      });
      await _load();
    }
  }

  void _selectArea(AreaPoint point) {
    setState(() {
      _standalonePoint = _shared == null ? point : null;
      _gpsCapturedAt = null;
      _items = null;
      _notice = null;
      _lastChecked = null;
    });
    if (_shared case final shared?) {
      unawaited(shared.select(point, 'Manually selected area', remember: true));
    } else {
      unawaited(_load());
    }
  }

  Future<void> _load() async {
    if (_busy) return;
    if (_shared case final shared?) {
      await shared.refresh();
      return;
    }
    final location = _point;
    if (location == null || !_hasUsableArea) {
      setState(() {
        _standalonePoint = null;
        _gpsCapturedAt = null;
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
      final items = readPublishedAlerts(result);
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
    final shared = context.watch<LocalConditions?>();
    final items = shared?.warnings ?? _items;
    final lastChecked = shared?.checkedWarningsAt ?? _lastChecked;
    final notice = _notice ?? shared?.warningError;
    final checking = _busy || shared?.refreshing == true;
    final checked =
        shared?.warningsCurrent ?? (_notice == null && _items != null);
    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: const Text('Area disaster alerts'),
        actions: [
          IconButton(
            tooltip: 'Refresh area alerts',
            onPressed: checking || _point == null ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: CitizenPage(
        onRefresh: _point == null ? null : _load,
        children: [
          if (shared?.point != null) const LocalWeatherCard(),
          if (notice != null) Semantics(liveRegion: true, child: Text(notice)),
          if (lastChecked != null)
            Text(
              'Last checked · ${DateTimeUtils.formatForDisplay(lastChecked)}',
            ),
          if (checking && lastChecked == null) const LinearProgressIndicator(),
          if (checked && items?.isEmpty == true)
            const Card(
              child: ListTile(
                leading: Icon(Icons.notifications_none),
                title: Text('No published alerts for this area.'),
              ),
            ),
          ..._alertCards(items),
          AreaLookup(
            title: _point == null
                ? 'Choose an alert area'
                : 'Change alert area',
            description:
                'View alerts published through ResQ-Safe 360 for the area you check.',
            manualAction: 'Check area alerts',
            busy: _busy,
            locationLabel: _point == null
                ? 'Use current location'
                : 'Update location',
            onLocate: _locate,
            onSelect: _selectArea,
          ),
          if (shared == null && _point != null)
            if (_point case final point?)
              Text(
                _gpsCapturedAt == null
                    ? 'Selected area · ${point.latitude.toStringAsFixed(3)}, ${point.longitude.toStringAsFixed(3)}'
                    : 'Area matched to your recent device location',
              ),
          if (shared == null && _point != null)
            if (_point case final point?)
              OutlinedButton.icon(
                icon: const Icon(Icons.cloud_outlined),
                onPressed: () =>
                    Navigator.pushNamed(context, '/weather', arguments: point),
                label: const Text('View weather for this area'),
              ),
        ],
      ),
    );
  }

  List<Widget> _alertCards(List<Map<String, dynamic>>? items) => [
    for (final item in items ?? const <Map<String, dynamic>>[])
      Card(
        key: ValueKey(item['id']),
        child: ListTile(
          leading: Icon(
            item['sourceKind'] == 'DEMO'
                ? Icons.science_outlined
                : Icons.campaign_outlined,
          ),
          title: Text(item['title'] as String),
          subtitle: Text(
            '${item['sourceKind'] == 'DEMO' ? 'Simulation · ' : ''}'
            '${item['type']} · ${item['severity']} · ${_status(item)}\n'
            '${item['area']} · Published ${DateTimeUtils.formatForDisplay(_date(item['publishedAt']))}',
          ),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => showDialog<void>(
            context: context,
            builder: (context) => AlertDialog(
              icon: Icon(
                item['sourceKind'] == 'DEMO'
                    ? Icons.science_outlined
                    : Icons.campaign_outlined,
              ),
              title: Text(item['title'] as String),
              content: SingleChildScrollView(
                child: Text(
                  [
                    item['sourceKind'] == 'DEMO'
                        ? 'Local exercise'
                        : item['source'] as String,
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
  ];
}

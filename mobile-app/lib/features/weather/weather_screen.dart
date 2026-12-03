import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/errors/app_exception.dart' show ServerException;
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/area_lookup.dart';
import '../../core/widgets/citizen_page.dart';
import '../../core/widgets/citizen_scaffold.dart';
import '../../data/remote/api_client.dart';
import '../../services/location_service.dart';
import 'local_conditions.dart';
import 'weather_condition.dart';

class WeatherScreen extends StatefulWidget {
  const WeatherScreen({super.key, this.initialArea});

  final AreaPoint? initialArea;

  @override
  State<WeatherScreen> createState() => _WeatherScreenState();
}

class _WeatherScreenState extends State<WeatherScreen> {
  late LocalConditions _conditions;
  bool _initialized = false;
  bool _ownsConditions = false;
  AreaPoint? get _point => _conditions.point;
  AreaPoint? get _forecastPoint => _conditions.point;
  AreaPoint? _localPoint;
  Timer? _localTimer;
  Timer? _localExpiryTimer;
  Map<String, dynamic>? _localized;
  DateTime? _nextLocalRefresh;
  String? _localNotice;
  bool _localLoading = false;
  String? _notice;
  bool _locating = false;

  @override
  void initState() {
    super.initState();
    _localTimer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (!mounted ||
          _locating ||
          ModalRoute.of(context)?.isCurrent != true ||
          WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) {
        return;
      }
      final due = _nextLocalRefresh;
      if (_point != null && (due == null || !DateTime.now().isBefore(due))) {
        unawaited(_refreshLocalized());
      }
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_initialized) return;
    _initialized = true;
    final shared = context.read<LocalConditions?>();
    _ownsConditions = shared == null;
    _conditions = shared ?? LocalConditions(context.read<ApiClient>());
    _localPoint = _point;
    _conditions.addListener(_onConditionsChanged);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (widget.initialArea case final point? when point != _point) {
        unawaited(_lookup(point.latitude, point.longitude, 'Selected area'));
      } else if (_point != null) {
        unawaited(_refreshLocalized());
      }
    });
  }

  void _onConditionsChanged() {
    if (!mounted) return;
    if (_localPoint != _point) {
      _localPoint = _point;
      _localExpiryTimer?.cancel();
      _nextLocalRefresh = null;
      _localized = null;
      _localNotice = null;
    }
    setState(() {});
  }

  @override
  void dispose() {
    _conditions.removeListener(_onConditionsChanged);
    if (_ownsConditions) _conditions.dispose();
    _localTimer?.cancel();
    _localExpiryTimer?.cancel();
    super.dispose();
  }

  Future<void> _useDeviceLocation() async {
    final location = context.read<LocationService>();
    setState(() {
      _locating = true;
      _notice = null;
    });
    try {
      var permission = await location.checkPermission();
      if (permission == LocationPermissionStatus.denied ||
          permission == LocationPermissionStatus.unavailable) {
        permission = await location.requestPermission();
      }
      if (!mounted) return;
      if (permission != LocationPermissionStatus.granted) {
        setState(
          () => _notice =
              '${permission.userLabel}. Enter coordinates to choose an area.',
        );
        return;
      }
      final fix = await location.getCurrentLocation(
        timeout: const Duration(seconds: 6),
      );
      if (!mounted) return;
      if (fix == null || !fix.isCurrent) {
        setState(
          () => _notice =
              'Current location unavailable. Enter coordinates to choose an area.',
        );
        return;
      }
      await _lookup(fix.latitude, fix.longitude, 'Near device location');
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _notice =
            'Current location unavailable. Enter coordinates to choose an area.',
      );
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  Future<void> _lookup(double latitude, double longitude, String label) async {
    final request = _conditions.select(
      (latitude: latitude, longitude: longitude),
      label,
      remember: label == 'Manually selected area',
      forgetSavedArea: label == 'Near device location' && !_ownsConditions,
    );
    await Future.wait([request, _refreshLocalized()]);
  }

  Future<void> _refreshAll() async {
    await Future.wait([_conditions.refresh(), _refreshLocalized()]);
  }

  Future<void> _refreshLocalized() async {
    final point = _forecastPoint;
    if (!mounted || _localLoading || point == null) return;
    final api = context.read<ApiClient>();
    if (api.authToken == null) {
      setState(() {
        _localized = null;
        _localNotice = 'Sign in and connect to request localized intelligence.';
      });
      return;
    }
    setState(() => _localLoading = true);
    var next = const Duration(seconds: 45);
    try {
      final response = await api.post(
        '/api/v1/weather/local-intelligence',
        body: {'latitude': point.latitude, 'longitude': point.longitude},
      );
      final data = response['data'];
      if (response['success'] != true ||
          data is! Map<String, dynamic> ||
          DateTime.tryParse(data['validUntil']?.toString() ?? '') == null ||
          !const {
            'QUEUED',
            'PROCESSING',
            'RETRY_REQUIRED',
            'UNAVAILABLE',
            'READY',
          }.contains(data['state']) ||
          (data['result'] != null && data['result'] is! Map<String, dynamic>)) {
        throw const FormatException('Invalid localized weather response');
      }
      if (!mounted || point != _forecastPoint) return;
      final remaining = DateTime.parse(
        data['validUntil'] as String,
      ).difference(DateTime.now());
      _localExpiryTimer?.cancel();
      if (remaining > Duration.zero) {
        _localExpiryTimer = Timer(remaining, () {
          if (mounted) setState(() {});
        });
      }
      setState(() {
        _localized = data;
        _localNotice = switch (data['state']) {
          'QUEUED' ||
          'PROCESSING' => 'This area is queued for background assessment.',
          'RETRY_REQUIRED' =>
            'The assessment is temporarily unavailable. The service will retry.',
          'UNAVAILABLE' =>
            data['freshness'] == 'STALE'
                ? 'The previous estimate expired. Check again for current conditions.'
                : 'No usable forecast estimate is available.',
          _ => null,
        };
      });
      if (data['state'] == 'QUEUED' || data['state'] == 'PROCESSING') {
        next = const Duration(seconds: 15);
      }
    } catch (error) {
      if (!mounted || point != _forecastPoint) return;
      final unconfigured =
          error is ServerException &&
          error.statusCode == 503 &&
          error.message.contains('not configured');
      next = unconfigured
          ? const Duration(hours: 1)
          : const Duration(minutes: 1);
      setState(() {
        _localized = null;
        _localNotice = switch (error) {
          ServerException(statusCode: 503, message: final message)
              when message.contains('not configured') =>
            'Localized advisory analysis is not configured for this deployment.',
          ServerException(statusCode: 429) =>
            'Localized weather is busy. Try again shortly.',
          _ =>
            'Localized intelligence unavailable. Check your connection or try again.',
        };
      });
    } finally {
      if (mounted) {
        setState(() => _localLoading = false);
        _nextLocalRefresh = DateTime.now().add(
          point == _forecastPoint ? next : Duration.zero,
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final busy = _conditions.refreshing || _locating || _localLoading;
    final sample = _conditions.usableForecast;
    final expired = _conditions.forecast != null && sample == null;
    final notice = _notice ?? _conditions.weatherError;
    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: const Text('Local weather'),
        actions: [
          IconButton(
            tooltip: 'Refresh weather',
            icon: const Icon(Icons.refresh),
            onPressed: _point == null || busy ? null : _refreshAll,
          ),
        ],
      ),
      body: CitizenPage(
        onRefresh: _point == null || busy ? null : _refreshAll,
        children: [
          AreaLookup(
            title: 'Weather for your area',
            description:
                'Check current conditions and a three-day forecast. The weather provider receives approximate coordinates.',
            manualAction: 'Show area forecast',
            locationLabel: _point == null
                ? 'Use current location'
                : 'Update location',
            busy: busy,
            onLocate: _useDeviceLocation,
            onSelect: (point) {
              setState(() => _notice = null);
              unawaited(
                _lookup(
                  point.latitude,
                  point.longitude,
                  'Manually selected area',
                ),
              );
            },
          ),
          if (sample == null && (_conditions.refreshing || _locating))
            const LinearProgressIndicator(),
          if (notice != null || expired)
            Semantics(
              liveRegion: true,
              child: Card(
                margin: EdgeInsets.zero,
                child: ListTile(
                  leading: const Icon(Icons.cloud_off_outlined),
                  title: Text(
                    expired
                        ? 'Saved weather expired. Refresh for new conditions.'
                        : notice!,
                  ),
                  trailing: _point == null
                      ? null
                      : TextButton(
                          onPressed: busy ? null : _refreshAll,
                          child: const Text('Retry'),
                        ),
                ),
              ),
            ),
          if (sample != null) ..._forecastWidgets(sample),
          if (_conditions.placeName != null)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(
                onPressed: () =>
                    launchUrl(Uri.parse('https://www.geonames.org/export/')),
                child: const Text('Place names by GeoNames'),
              ),
            ),
          if (_point case final point?)
            OutlinedButton.icon(
              icon: const Icon(Icons.campaign_outlined),
              onPressed: () => Navigator.pushNamed(
                context,
                '/area_alerts',
                arguments: point,
              ),
              label: const Text('Check alerts for this area'),
            ),
          if (_point != null)
            Card(
              margin: EdgeInsets.zero,
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: _localizedWidgets(),
                ),
              ),
            ),
        ],
      ),
    );
  }

  List<Widget> _localizedWidgets() {
    final snapshot = _localized;
    final expiry = DateTime.tryParse(snapshot?['validUntil']?.toString() ?? '');
    final expired = expiry != null && !DateTime.now().isBefore(expiry);
    final updated = DateTime.tryParse(
      snapshot?['assessedAt']?.toString() ?? '',
    );
    final result = expired
        ? null
        : snapshot?['result'] as Map<String, dynamic>?;
    final estimate = result?['forecast'];
    final sources =
        (result?['sources'] as List?)?.whereType<Map>() ?? const <Map>[];
    final providers =
        (result?['providers'] as List?)?.whereType<Map>() ?? const <Map>[];
    final community =
        (result?['communityObservations'] as List?)?.whereType<Map>() ??
        const <Map>[];
    final incidents =
        (result?['verifiedIncidents'] as List?)?.whereType<Map>() ??
        const <Map>[];
    return [
      Text(
        'Localized weather and disaster intelligence',
        style: Theme.of(context).textTheme.titleLarge,
      ),
      const Text(
        'Approximate area within 5 km of the forecast grid point. Forecast estimates and local reports are separate evidence.',
      ),
      if (_localLoading) const LinearProgressIndicator(),
      if (expired)
        const Text('Previous assessment expired. Refresh for a new estimate.'),
      if (_localNotice case final notice?) Text(notice),
      if (result != null) ...[
        if (result['mode'] == 'SIMULATED')
          const Text('Simulation · Fixture weather data'),
        if (updated != null)
          Text(
            'Assessment updated · ${DateTimeUtils.formatForDisplay(updated)}',
          ),
        if (estimate is Map) ...[
          const Text('Forecast estimate · Advisory'),
          Text(
            'Rain · ${estimate['rain_mm']} mm/h · Wind · ${estimate['wind_kmh']} km/h · Temperature · ${estimate['temp_c']} °C',
          ),
          if (estimate['rainClass'] case final String rain)
            Text(
              estimate['adjustedByReports'] == true
                  ? 'Local wet-conditions advisory · $rain'
                  : 'Estimated rain category · $rain',
            ),
          Text(
            estimate['evidenceStrength'] == 'MULTIPLE_SOURCES_AGREE'
                ? 'Forecast sources agree within configured limits.'
                : 'Limited weather evidence or disagreement between sources.',
          ),
        ],
        for (final source in sources)
          Text(
            '${source['name']} · Forecast valid ${DateTimeUtils.formatForDisplay(DateTime.tryParse(source['validAt']?.toString() ?? ''))} '
            '· ${_sourceAge(source['fetchedAt'])}',
          ),
        for (final provider in providers)
          if (provider['status'] != 'FETCHED')
            Text(
              '${provider['name']} · ${provider['status'] == 'CACHED' ? 'Cached forecast' : 'Unavailable'}',
            ),
        Text(
          'Reviewed community observations · ${result['acceptedReports']} distinct reports',
        ),
        for (final item in community)
          Text('${_evidenceLabel(item['kind'])} · ${item['count']}'),
        if (incidents.isNotEmpty) const Text('Authority-verified incidents'),
        for (final item in incidents)
          Text('${_evidenceLabel(item['kind'])} · ${item['count']}'),
        if (result['coverageLimited'] == true)
          const Text('Local evidence coverage is limited.'),
        for (final note
            in (result['providerNotes'] as List?)?.whereType<String>() ??
                const <String>[])
          Text(note),
        for (final limit
            in (result['limitations'] as List?)?.whereType<String>() ??
                const <String>[])
          Text(limit),
      ],
    ];
  }

  String _sourceAge(Object? value) {
    final fetched = DateTime.tryParse(value?.toString() ?? '');
    if (fetched == null) return 'Retrieval time unavailable';
    final minutes = DateTime.now().difference(fetched).inMinutes;
    return 'Retrieved ${minutes < 0 ? 0 : minutes} min ago';
  }

  String _evidenceLabel(Object? value) =>
      value?.toString().replaceAll('_', ' ').toLowerCase() ?? 'Unknown';

  List<Widget> _forecastWidgets(Map<String, dynamic> sample) {
    final current = sample['current'] as Map<String, dynamic>;
    final fetched = DateTime.parse(sample['retrievedAt'] as String);
    final valid = DateTime.parse(current['validAt'] as String);
    final stale = _conditions.forecastStale;
    final theme = Theme.of(context);
    return [
      Card(
        margin: EdgeInsets.zero,
        color: stale ? const Color(0xFFFFF3DC) : const Color(0xFFE6F0FF),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                stale ? 'Weather data · Stale' : 'Current conditions',
                style: theme.textTheme.titleLarge,
              ),
              Text(_conditions.areaLabel),
              const SizedBox(height: 16),
              Wrap(
                spacing: 14,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Icon(_weatherIcon(current['weatherCode']), size: 36),
                  if (current['temperatureC'] case final num value)
                    Text('$value °C', style: theme.textTheme.headlineLarge),
                  if (weatherCondition(current['weatherCode'])
                      case final condition?)
                    Text(condition, style: theme.textTheme.titleMedium),
                ],
              ),
              const SizedBox(height: 18),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  _metric(
                    'Humidity',
                    current['humidityPercent'],
                    '%',
                    Icons.water_drop_outlined,
                  ),
                  _metric(
                    'Wind',
                    current['windKmh'],
                    ' km/h',
                    Icons.air_rounded,
                  ),
                  _metric(
                    'Precipitation',
                    current['precipitationMm'],
                    ' mm',
                    Icons.umbrella_outlined,
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Text('Source · ${sample['source']}'),
              Text('Last updated · ${DateTimeUtils.formatForDisplay(fetched)}'),
              Text('Model time · ${DateTimeUtils.formatForDisplay(valid)}'),
            ],
          ),
        ),
      ),
      if ((sample['forecast'] as List).isNotEmpty) ...[
        Card(
          margin: EdgeInsets.zero,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
                child: Text(
                  'Three-day forecast (UTC)',
                  style: theme.textTheme.titleMedium,
                ),
              ),
              for (final Map<String, dynamic> day in sample['forecast'] as List)
                ListTile(
                  leading: Icon(_weatherIcon(day['weatherCode'])),
                  title: Text(day['day'] as String? ?? 'Forecast'),
                  subtitle: Text(
                    [
                      ?weatherCondition(day['weatherCode']),
                      if (day['minC'] case final num value) 'Low $value °C',
                      if (day['maxC'] case final num value) 'High $value °C',
                      if (day['precipitationMm'] case final num value)
                        '$value mm precipitation',
                    ].join(' · '),
                  ),
                ),
            ],
          ),
        ),
      ],
    ];
  }

  Widget _metric(String label, Object? value, String unit, IconData icon) =>
      Chip(
        avatar: Icon(icon, size: 18),
        label: Text(
          value is num ? '$label · $value$unit' : '$label unavailable',
        ),
        backgroundColor: Colors.white,
        side: BorderSide.none,
      );

  IconData _weatherIcon(Object? code) => switch (code) {
    0 || 1 => Icons.wb_sunny_outlined,
    95 || 96 || 99 => Icons.thunderstorm_outlined,
    71 || 73 || 75 || 77 || 85 || 86 => Icons.ac_unit,
    51 ||
    53 ||
    55 ||
    56 ||
    57 ||
    61 ||
    63 ||
    65 ||
    66 ||
    67 ||
    80 ||
    81 ||
    82 => Icons.water_drop_outlined,
    _ => Icons.cloud_outlined,
  };
}

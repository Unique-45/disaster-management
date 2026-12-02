import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:provider/provider.dart';

import '../../core/errors/app_exception.dart' show ServerException;
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/freshness_badge.dart';
import '../../core/widgets/status_badge.dart';
import '../../data/remote/api_client.dart';
import '../../models/app_alert.dart';
import '../../models/emergency.dart';
import '../../models/sync_state.dart';
import '../../services/location_service.dart';
import 'alert_failure.dart';
import 'alerts_controller.dart';

class _PresetLocation {
  final String name;
  final double latitude;
  final double longitude;
  const _PresetLocation(this.name, this.latitude, this.longitude);
}

const _presetLocations = <_PresetLocation>[
  _PresetLocation('New Delhi', 28.61, 77.21),
  _PresetLocation('Mumbai', 19.08, 72.88),
  _PresetLocation('Bengaluru', 12.97, 77.59),
  _PresetLocation('Chennai', 13.08, 80.27),
  _PresetLocation('Kolkata', 22.57, 88.36),
];

class AlertsScreen extends StatefulWidget {
  const AlertsScreen({super.key});

  @override
  State<AlertsScreen> createState() => _AlertsScreenState();
}

class _AlertsScreenState extends State<AlertsScreen> {
  final _latController = TextEditingController();
  final _lonController = TextEditingController();
  final _manualFormKey = GlobalKey<FormState>();

  bool _refreshing = false;
  bool _locating = false;
  bool _weatherLoading = false;
  bool _areaAlertsLoading = false;
  bool _locationDenied = false;

  (double, double)? _selectedPoint;
  String? _selectedAreaLabel;
  String? _locationNotice;
  String? _weatherNotice;
  String? _areaAlertsNotice;
  Map<String, dynamic>? _weatherData;
  List<Map<String, dynamic>> _areaAlerts = [];
  DateTime? _areaAlertsCheckedAt;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        _initLocationAndWeather();
      }
    });
  }

  @override
  void dispose() {
    _latController.dispose();
    _lonController.dispose();
    super.dispose();
  }

  Future<void> _initLocationAndWeather() async {
    final locationService = context.read<LocationService?>();
    if (locationService == null) {
      setState(() {
        _locationDenied = true;
        _locationNotice =
            'Location service unavailable. Select a city or enter coordinates.';
      });
      return;
    }

    setState(() {
      _locating = true;
      _locationNotice = null;
    });

    try {
      var permission = await locationService.checkPermission();
      if (permission == LocationPermissionStatus.denied ||
          permission == LocationPermissionStatus.unavailable) {
        permission = await locationService.requestPermission();
      }
      if (!mounted) return;

      if (permission != LocationPermissionStatus.granted) {
        setState(() {
          _locationDenied = true;
          _locationNotice =
              '${permission.userLabel}. Select a city or enter coordinates below for local weather and area alerts.';
        });
        return;
      }

      final fix = await locationService.getCurrentLocation(
        timeout: const Duration(seconds: 6),
      );
      if (!mounted) return;
      if (fix == null || !fix.isCurrent) {
        setState(() {
          _locationDenied = true;
          _locationNotice =
              'Unable to determine GPS location. Select a city or enter coordinates.';
        });
        return;
      }

      setState(() {
        _locationDenied = false;
        _locationNotice = null;
      });
      await _selectLocation(fix.latitude, fix.longitude, 'Current GPS location');
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _locationDenied = true;
        _locationNotice =
            'Location permission unavailable. Select a city or enter coordinates.';
      });
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  Future<void> _selectLocation(
    double latitude,
    double longitude,
    String label,
  ) async {
    final rounded = (
      double.parse(latitude.toStringAsFixed(2)),
      double.parse(longitude.toStringAsFixed(2)),
    );
    setState(() {
      if (_selectedPoint != rounded) {
        _weatherData = null;
      }
      _selectedPoint = rounded;
      _selectedAreaLabel = label;
      _locationNotice = null;
    });
    await Future.wait([_loadWeather(), _loadAreaAlerts()]);
  }

  Future<void> _refreshAll() async {
    if (_refreshing) return;
    _refreshing = true;
    try {
      final controller = context.read<AlertsController>();
      await Future.wait([
        controller.loadAlerts(),
        if (_selectedPoint != null) _loadWeather(),
        if (_selectedPoint != null) _loadAreaAlerts(),
      ]);
    } finally {
      _refreshing = false;
      if (mounted) setState(() {});
    }
  }

  Future<void> _loadAreaAlerts() async {
    final point = _selectedPoint;
    final api = context.read<ApiClient?>();
    if (point == null || api == null || _areaAlertsLoading) return;

    setState(() {
      _areaAlertsLoading = true;
      _areaAlertsNotice = null;
    });

    try {
      final response = await api.post(
        '/api/v1/disaster-alerts/feed',
        body: {'latitude': point.$1, 'longitude': point.$2},
      );
      final data = response['data'];
      if (response['success'] != true ||
          data is! Map<String, dynamic> ||
          data['items'] is! List) {
        throw const FormatException('Invalid disaster alert feed');
      }
      if (!mounted) return;
      setState(() {
        _areaAlerts = (data['items'] as List<dynamic>)
            .whereType<Map<String, dynamic>>()
            .toList(growable: false);
        _areaAlertsCheckedAt = DateTime.now();
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _areaAlertsNotice = isAlertAccessFailure(error)
            ? 'Sign in as a citizen to check location-specific emergency broadcasts.'
            : 'Official area disaster alerts are temporarily unavailable.';
      });
    } finally {
      if (mounted) setState(() => _areaAlertsLoading = false);
    }
  }

  Future<void> _loadWeather() async {
    final point = _selectedPoint;
    final api = context.read<ApiClient?>();
    if (point == null || api == null || _weatherLoading) return;

    setState(() {
      _weatherLoading = true;
      _weatherNotice = null;
    });

    try {
      final response = await api.post(
        '/api/v1/weather/current',
        body: {'latitude': point.$1, 'longitude': point.$2},
      );
      final data = response['data'];
      if (response['success'] != true ||
          data is! Map<String, dynamic> ||
          data['current'] is! Map<String, dynamic>) {
        throw const FormatException('Invalid weather response');
      }
      if (!mounted) return;
      setState(() {
        _weatherData = data;
        if (data['state'] == 'STALE') {
          _weatherNotice =
              'Live Open-Meteo refresh failed. Showing cached weather.';
        }
      });
    } catch (error) {
      // Fallback to direct Open-Meteo API if backend is unavailable or rate-limited
      try {
        final direct = await _fetchDirectOpenMeteo(point.$1, point.$2);
        if (!mounted) return;
        setState(() {
          _weatherData = direct;
          _weatherNotice = null;
        });
        return;
      } catch (_) {
        // Report original/weather failure below if direct fallback also fails
      }
      if (!mounted) return;
      final message = switch (error) {
        ServerException(code: 'WEATHER_RATE_LIMIT') =>
          'Weather requests are temporarily rate-limited.',
        ServerException(statusCode: 504) =>
          'Weather provider request timed out.',
        _ => 'Local weather from Open-Meteo is temporarily unavailable.',
      };
      setState(() {
        _weatherNotice = _weatherData == null
            ? message
            : '$message Showing last loaded weather.';
      });
    } finally {
      if (mounted) setState(() => _weatherLoading = false);
    }
  }

  Future<Map<String, dynamic>> _fetchDirectOpenMeteo(
    double latitude,
    double longitude,
  ) async {
    final uri = Uri.https('api.open-meteo.com', '/v1/forecast', {
      'latitude': latitude.toStringAsFixed(2),
      'longitude': longitude.toStringAsFixed(2),
      'timezone': 'GMT',
      'temperature_unit': 'celsius',
      'wind_speed_unit': 'kmh',
      'precipitation_unit': 'mm',
      'forecast_days': '3',
      'current':
          'temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m,wind_gusts_10m',
      'hourly':
          'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m',
      'daily':
          'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max',
    });
    final res = await http.get(uri).timeout(const Duration(seconds: 8));
    if (res.statusCode != 200) {
      throw const FormatException('Open-Meteo unavailable');
    }
    final raw = jsonDecode(res.body) as Map<String, dynamic>;
    final current = raw['current'] as Map<String, dynamic>;
    final hourly = raw['hourly'] as Map<String, dynamic>?;
    final daily = raw['daily'] as Map<String, dynamic>?;
    final nowPrefix = (current['time'] ?? '').toString();
    final hourTimes = (hourly?['time'] as List<dynamic>? ?? []).cast<String>();
    final startIdx = hourTimes.indexWhere(
      (t) => t.compareTo(nowPrefix.length >= 13 ? nowPrefix.substring(0, 13) : nowPrefix) >= 0,
    );
    final offset = startIdx < 0 ? 0 : startIdx;
    final hourlyItems = <Map<String, dynamic>>[];
    for (var i = offset; i < hourTimes.length && hourlyItems.length < 24; i++) {
      hourlyItems.add({
        'time': '${hourTimes[i]}Z',
        'temperatureC': (hourly?['temperature_2m'] as List?)?[i],
        'rainProbabilityPercent':
            (hourly?['precipitation_probability'] as List?)?[i],
        'precipitationMm': (hourly?['precipitation'] as List?)?[i],
        'weatherCode': (hourly?['weather_code'] as List?)?[i],
        'windKmh': (hourly?['wind_speed_10m'] as List?)?[i],
      });
    }
    final dailyTimes = (daily?['time'] as List<dynamic>? ?? []).cast<String>();
    final forecastItems = <Map<String, dynamic>>[];
    for (var i = 0; i < dailyTimes.length; i++) {
      forecastItems.add({
        'day': dailyTimes[i],
        'weatherCode': (daily?['weather_code'] as List?)?[i],
        'minC': (daily?['temperature_2m_min'] as List?)?[i],
        'maxC': (daily?['temperature_2m_max'] as List?)?[i],
        'precipitationMm': (daily?['precipitation_sum'] as List?)?[i],
        'rainProbabilityMaxPercent':
            (daily?['precipitation_probability_max'] as List?)?[i],
      });
    }
    return {
      'source': 'Open-Meteo',
      'retrievedAt': DateTime.now().toIso8601String(),
      'state': 'CURRENT',
      'current': {
        'temperatureC': current['temperature_2m'],
        'humidityPercent': current['relative_humidity_2m'],
        'precipitationMm': current['precipitation'],
        'rainMm': current['rain'] ?? current['precipitation'],
        'rainProbabilityPercent': hourlyItems.isNotEmpty
            ? hourlyItems.first['rainProbabilityPercent']
            : null,
        'weatherCode': current['weather_code'],
        'windKmh': current['wind_speed_10m'],
        'windGustsKmh': current['wind_gusts_10m'],
      },
      'hourly': hourlyItems,
      'forecast': forecastItems,
    };
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AlertsController>();
    final anyLoading =
        _refreshing ||
        _locating ||
        _weatherLoading ||
        _areaAlertsLoading ||
        controller.isLoading;

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          tooltip: 'Back',
          onPressed: () {
            if (Navigator.canPop(context)) {
              Navigator.pop(context);
            } else {
              Navigator.pushReplacementNamed(context, '/');
            }
          },
        ),
        title: const Text('Disaster & Weather Alerts'),
        actions: [
          IconButton(
            icon: anyLoading
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.refresh),
            tooltip: 'Refresh alerts and weather',
            onPressed: anyLoading ? null : _refreshAll,
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refreshAll,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          children: [
            if (anyLoading)
              const Padding(
                padding: EdgeInsets.only(bottom: 12),
                child: LinearProgressIndicator(),
              ),
            _buildAreaDisasterAlertsSection(context, controller),
            const SizedBox(height: 24),
            _buildLocalWeatherSection(context),
            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }

  Widget _buildAreaDisasterAlertsSection(
    BuildContext context,
    AlertsController controller,
  ) {
    final weatherAlerts = controller.alerts;
    final hasFeedAlerts = _areaAlerts.isNotEmpty || weatherAlerts.isNotEmpty;
    final weatherServiceDown =
        controller.errorMessage != null && weatherAlerts.isEmpty;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Icon(Icons.campaign_outlined, color: AppColors.primary),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'Area Disaster Alerts',
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.bold),
              ),
            ),
            if (_areaAlertsCheckedAt != null)
              Text(
                DateTimeUtils.formatTimeOnly(_areaAlertsCheckedAt!),
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textMuted,
                ),
              ),
          ],
        ),
        const SizedBox(height: 4),
        const Text(
          'Official warnings (flood, heavy rainfall, cyclone, storm, heatwave, earthquake).',
          style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
        ),
        const SizedBox(height: 12),

        if (controller.showingCache)
          _InfoBanner(
            icon: Icons.cloud_off,
            message:
                '${controller.errorMessage ?? 'Live alert feed could not be refreshed.'} Showing saved alerts.',
            actionLabel: 'Retry',
            onAction: controller.loadAlerts,
          ),

        if (_areaAlertsNotice != null)
          _InfoBanner(
            icon: Icons.info_outline,
            message: _areaAlertsNotice!,
            actionLabel: _selectedPoint != null ? 'Retry' : null,
            onAction: _selectedPoint != null ? _loadAreaAlerts : null,
          ),

        if (weatherServiceDown && _areaAlerts.isEmpty)
          _InfoBanner(
            icon: Icons.warning_amber_rounded,
            message:
                'Official alerts are temporarily unavailable. Please try refreshing shortly.',
            actionLabel: 'Retry',
            onAction: _refreshAll,
          ),

        if (!hasFeedAlerts &&
            !controller.isLoading &&
            !_areaAlertsLoading &&
            !weatherServiceDown &&
            _areaAlertsNotice == null)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: const [
                  Icon(Icons.verified_user_outlined, color: Colors.green),
                  SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      'No active official disaster alerts for this area.',
                      style: TextStyle(color: AppColors.textSecondary),
                    ),
                  ),
                ],
              ),
            ),
          ),

        for (final item in _areaAlerts) _buildAreaFeedCard(item),
        for (final alert in weatherAlerts) _buildWeatherAlertCard(controller, alert),
      ],
    );
  }

  Severity _parseSeverity(String raw) => switch (raw.toUpperCase()) {
    'CRITICAL' => Severity.critical,
    'HIGH' => Severity.high,
    'MEDIUM' || 'MODERATE' => Severity.moderate,
    'LOW' => Severity.low,
    _ => Severity.unknown,
  };

  Widget _buildAreaFeedCard(Map<String, dynamic> item) {
    final severity = (item['severity'] ?? 'UNKNOWN').toString().toUpperCase();
    final title = (item['title'] ?? 'Official Disaster Alert').toString();
    final description = (item['description'] ?? '').toString();
    final area = item['area']?.toString();
    final source = (item['source'] ?? 'Official Authority').toString();
    final type = (item['type'] ?? 'OTHER').toString();
    final status = (item['status'] ?? 'PUBLISHED').toString();
    final expiresAt = DateTime.tryParse(item['expiresAt']?.toString() ?? '');

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '$type • $source ($status)',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFF1565C0),
                        ),
                      ),
                    ],
                  ),
                ),
                StatusBadge.severity(_parseSeverity(severity)),
              ],
            ),
            if (description.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(description, style: const TextStyle(fontSize: 14, height: 1.35)),
            ],
            const SizedBox(height: 8),
            Wrap(
              spacing: 12,
              runSpacing: 4,
              children: [
                if (area != null && area.isNotEmpty)
                  Text(
                    'Area: $area',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textSecondary,
                    ),
                  ),
                if (expiresAt != null)
                  Text(
                    'Valid until: ${DateTimeUtils.formatForDisplay(expiresAt)}',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textMuted,
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildWeatherAlertCard(AlertsController controller, AppAlert alert) {
    final isOfficial = alert.sourceType.isOfficial;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        alert.title,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          Icon(
                            isOfficial
                                ? Icons.verified
                                : Icons.bluetooth_searching,
                            size: 13,
                            color: isOfficial
                                ? const Color(0xFF1565C0)
                                : const Color(0xFF6A1B9A),
                          ),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              alert.sourceType.label,
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: isOfficial
                                    ? const Color(0xFF1565C0)
                                    : const Color(0xFF6A1B9A),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                StatusBadge.severity(alert.severity),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              alert.message,
              style: const TextStyle(fontSize: 14, height: 1.3),
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                FreshnessBadge(
                  freshness:
                      controller.showingCache &&
                          alert.evaluatedFreshness == FreshnessState.current
                      ? FreshnessState.cached
                      : alert.evaluatedFreshness,
                ),
                if (alert.area != null)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.surfaceVariant,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      'Area: ${alert.area!}',
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            if (alert.sourceName != null)
              Text(
                'Source: ${alert.sourceName}',
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                ),
              ),
            if (alert.issuedAt != null)
              Text(
                'Issued: ${DateTimeUtils.formatForDisplay(alert.issuedAt)}'
                '${alert.validUntil != null ? " • Valid until: ${DateTimeUtils.formatTimeOnly(alert.validUntil)}" : ""}',
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textMuted,
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildLocalWeatherSection(BuildContext context) {
    final sample = _weatherData;
    final current = sample?['current'] as Map<String, dynamic>?;
    final hourly = (sample?['hourly'] as List<dynamic>?)
            ?.whereType<Map<String, dynamic>>()
            .toList() ??
        const <Map<String, dynamic>>[];
    final daily = (sample?['forecast'] as List<dynamic>?)
            ?.whereType<Map<String, dynamic>>()
            .toList() ??
        const <Map<String, dynamic>>[];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Icon(Icons.wb_cloudy_outlined, color: AppColors.primary),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'Local Weather',
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.bold),
              ),
            ),
            if (_selectedPoint != null)
              TextButton.icon(
                onPressed: _locating ? null : _initLocationAndWeather,
                icon: const Icon(Icons.my_location, size: 16),
                label: const Text('GPS'),
              ),
          ],
        ),
        const SizedBox(height: 8),

        // Location picker (always accessible when denied, or collapsible when active)
        Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (_selectedAreaLabel != null && _selectedPoint != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Text(
                      'Location: $_selectedAreaLabel (${_selectedPoint!.$1}, ${_selectedPoint!.$2})',
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 13,
                      ),
                    ),
                  ),
                if (_locationNotice != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Text(
                      _locationNotice!,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    ActionChip(
                      avatar: const Icon(Icons.my_location, size: 16),
                      label: const Text('Use GPS'),
                      onPressed: _locating ? null : _initLocationAndWeather,
                    ),
                    for (final preset in _presetLocations)
                      ChoiceChip(
                        label: Text(preset.name),
                        selected: _selectedAreaLabel == preset.name,
                        onSelected: (_) => _selectLocation(
                          preset.latitude,
                          preset.longitude,
                          preset.name,
                        ),
                      ),
                  ],
                ),
                if (_locationDenied || _selectedPoint == null) ...[
                  const SizedBox(height: 8),
                  ExpansionTile(
                    tilePadding: EdgeInsets.zero,
                    title: const Text(
                      'Enter custom coordinates',
                      style: TextStyle(fontSize: 13),
                    ),
                    children: [
                      Form(
                        key: _manualFormKey,
                        child: Row(
                          children: [
                            Expanded(
                              child: _coordField(_latController, 'Lat', 90),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: _coordField(_lonController, 'Lon', 180),
                            ),
                            const SizedBox(width: 8),
                            FilledButton(
                              onPressed: () {
                                if (_manualFormKey.currentState?.validate() !=
                                    true) {
                                  return;
                                }
                                _selectLocation(
                                  double.parse(_latController.text.trim()),
                                  double.parse(_lonController.text.trim()),
                                  'Custom location',
                                );
                              },
                              child: const Text('Load'),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        if (_weatherNotice != null)
          _InfoBanner(
            icon: Icons.cloud_off,
            message: _weatherNotice!,
            actionLabel: _selectedPoint != null ? 'Retry' : null,
            onAction: _selectedPoint != null ? _loadWeather : null,
          ),

        if (current != null) ...[
          _buildCurrentWeatherCard(sample!, current),
          if (hourly.isNotEmpty) ...[
            const SizedBox(height: 16),
            Text(
              'Hourly Forecast (UTC)',
              style: Theme.of(
                context,
              ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 8),
            SizedBox(
              height: 138,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: hourly.length,
                separatorBuilder: (_, _) => const SizedBox(width: 10),
                itemBuilder: (context, index) =>
                    _buildHourlyCard(hourly[index]),
              ),
            ),
          ],
          if (daily.isNotEmpty) ...[
            const SizedBox(height: 16),
            Text(
              '3-Day Outlook',
              style: Theme.of(
                context,
              ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 6),
            Card(
              child: Column(
                children: [
                  for (final day in daily)
                    ListTile(
                      dense: true,
                      leading: Icon(_weatherIcon(day['weatherCode'])),
                      title: Text(day['day']?.toString() ?? 'Forecast'),
                      subtitle: Text(
                        [
                          ?_conditionLabel(day['weatherCode']),
                          if (day['minC'] case final num min) 'Low $min°C',
                          if (day['maxC'] case final num max) 'High $max°C',
                          if (day['precipitationMm'] case final num rain)
                            '$rain mm',
                          if (day['rainProbabilityMaxPercent']
                              case final num prob)
                            '$prob% rain',
                        ].join(' · '),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ],
      ],
    );
  }

  Widget _buildCurrentWeatherCard(
    Map<String, dynamic> sample,
    Map<String, dynamic> current,
  ) {
    final temp = current['temperatureC'];
    final humidity = current['humidityPercent'];
    final rainfall = current['rainMm'] ?? current['precipitationMm'];
    final rainProb = current['rainProbabilityPercent'];
    final windSpeed = current['windKmh'];
    final windGusts = current['windGustsKmh'];
    final condition = _conditionLabel(current['weatherCode']) ?? 'Current';
    final retrievedAt = DateTime.tryParse(
      sample['retrievedAt']?.toString() ?? '',
    );

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  _weatherIcon(current['weatherCode']),
                  size: 40,
                  color: AppColors.primary,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        temp != null ? '$temp °C' : '-- °C',
                        style: const TextStyle(
                          fontSize: 28,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      Text(
                        condition,
                        style: const TextStyle(
                          fontSize: 14,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.surfaceVariant,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    sample['source']?.toString() ?? 'Open-Meteo',
                    style: const TextStyle(fontSize: 11),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 12,
              runSpacing: 10,
              children: [
                _metricChip(
                  Icons.water_drop_outlined,
                  'Humidity',
                  humidity != null ? '$humidity%' : '--',
                ),
                _metricChip(
                  Icons.grain,
                  'Rainfall',
                  rainfall != null ? '$rainfall mm' : '--',
                ),
                _metricChip(
                  Icons.umbrella_outlined,
                  'Rain Prob.',
                  rainProb != null ? '$rainProb%' : '--',
                ),
                _metricChip(
                  Icons.air,
                  'Wind',
                  windSpeed != null ? '$windSpeed km/h' : '--',
                ),
                _metricChip(
                  Icons.tornado_outlined,
                  'Gusts',
                  windGusts != null ? '$windGusts km/h' : '--',
                ),
              ],
            ),
            if (retrievedAt != null) ...[
              const SizedBox(height: 10),
              Text(
                'Updated: ${DateTimeUtils.formatForDisplay(retrievedAt)}',
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textMuted,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildHourlyCard(Map<String, dynamic> hour) {
    final parsed = DateTime.tryParse(hour['time']?.toString() ?? '');
    final timeLabel = parsed != null
        ? '${parsed.hour.toString().padLeft(2, '0')}:${parsed.minute.toString().padLeft(2, '0')}'
        : '--:--';
    final temp = hour['temperatureC'];
    final prob = hour['rainProbabilityPercent'];
    final rain = hour['precipitationMm'];

    return SizedBox(
      width: 96,
      child: Card(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                timeLabel,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
              Icon(
                _weatherIcon(hour['weatherCode']),
                size: 24,
                color: AppColors.primary,
              ),
              Text(
                temp != null ? '$temp°C' : '--',
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.bold,
                ),
              ),
              Text(
                prob != null ? '$prob% rain' : (rain != null ? '$rain mm' : ''),
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _metricChip(IconData icon, String label, String value) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: AppColors.surfaceVariant,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: AppColors.primary),
          const SizedBox(width: 6),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                label,
                style: const TextStyle(
                  fontSize: 10,
                  color: AppColors.textSecondary,
                ),
              ),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _coordField(
    TextEditingController controller,
    String label,
    int limit,
  ) {
    return TextFormField(
      controller: controller,
      maxLength: 12,
      decoration: InputDecoration(
        labelText: label,
        counterText: '',
        isDense: true,
      ),
      keyboardType: const TextInputType.numberWithOptions(
        decimal: true,
        signed: true,
      ),
      validator: (text) {
        final value = double.tryParse(text?.trim() ?? '');
        return value != null && value.isFinite && value.abs() <= limit
            ? null
            : 'Invalid';
      },
    );
  }

  IconData _weatherIcon(Object? code) => switch (code) {
    0 || 1 => Icons.wb_sunny_outlined,
    2 || 3 => Icons.wb_cloudy_outlined,
    45 || 48 => Icons.foggy,
    51 || 53 || 55 || 56 || 57 || 61 || 63 || 65 || 66 || 67 || 80 || 81 || 82 =>
      Icons.umbrella_outlined,
    71 || 73 || 75 || 77 || 85 || 86 => Icons.ac_unit,
    95 || 96 || 99 => Icons.thunderstorm_outlined,
    _ => Icons.cloud_outlined,
  };

  String? _conditionLabel(Object? code) => switch (code) {
    0 => 'Clear',
    1 => 'Mainly clear',
    2 => 'Partly cloudy',
    3 => 'Overcast',
    45 || 48 => 'Fog',
    51 || 53 || 55 => 'Drizzle',
    56 || 57 => 'Freezing drizzle',
    61 || 63 || 65 => 'Rain',
    66 || 67 => 'Freezing rain',
    71 || 73 || 75 || 77 => 'Snow',
    80 || 81 || 82 => 'Rain showers',
    85 || 86 => 'Snow showers',
    95 => 'Thunderstorm',
    96 || 99 => 'Thunderstorm with hail',
    _ => null,
  };
}

class _InfoBanner extends StatelessWidget {
  final IconData icon;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  const _InfoBanner({
    required this.icon,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      color: AppColors.surfaceVariant,
      child: ListTile(
        leading: Icon(icon, color: AppColors.primary),
        title: Text(message, style: const TextStyle(fontSize: 13)),
        trailing: actionLabel != null && onAction != null
            ? TextButton(onPressed: onAction, child: Text(actionLabel!))
            : null,
      ),
    );
  }
}

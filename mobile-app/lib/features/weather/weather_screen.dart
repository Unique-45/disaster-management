import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/errors/app_exception.dart' show ServerException;
import '../../core/utils/date_time_utils.dart';
import '../../data/remote/api_client.dart';
import '../../services/location_service.dart';
import '../alerts/alert_failure.dart';

class WeatherScreen extends StatefulWidget {
  const WeatherScreen({super.key});

  @override
  State<WeatherScreen> createState() => _WeatherScreenState();
}

class _WeatherScreenState extends State<WeatherScreen> {
  final _latitude = TextEditingController();
  final _longitude = TextEditingController();
  final _manualForm = GlobalKey<FormState>();
  (double, double)? _point;
  Map<String, dynamic>? _sample;
  Timer? _refreshTimer;
  String? _notice;
  String? _area;
  bool _loading = false;
  bool _locating = false;

  @override
  void initState() {
    super.initState();
    _refreshTimer = Timer.periodic(const Duration(minutes: 15), (_) {
      if (WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed &&
          ModalRoute.of(context)?.isCurrent == true) {
        _refresh();
      }
    });
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    _latitude.dispose();
    _longitude.dispose();
    super.dispose();
  }

  Future<void> _useDeviceLocation() async {
    final location = context.read<LocationService>();
    setState(() => _locating = true);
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
      await _lookup(
        fix.latitude,
        fix.longitude,
        'Device area at time of lookup',
      );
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
    final point = (
      double.parse(latitude.toStringAsFixed(2)),
      double.parse(longitude.toStringAsFixed(2)),
    );
    setState(() {
      if (point != _point) _sample = null;
      _point = point;
      _area = label;
    });
    await _refresh();
  }

  Future<void> _refresh() async {
    final point = _point;
    if (_loading || point == null) return;
    final api = context.read<ApiClient>();
    setState(() {
      _notice = null;
      _loading = true;
    });
    try {
      final response = await api.post(
        '/api/v1/weather/current',
        body: {'latitude': point.$1, 'longitude': point.$2},
      );
      final data = response['data'];
      if (response['success'] != true ||
          data is! Map<String, dynamic> ||
          !const {'CURRENT', 'STALE'}.contains(data['state']) ||
          data['source'] is! String ||
          data['retrievedAt'] is! String ||
          DateTime.tryParse(data['retrievedAt'] as String) == null ||
          data['current'] is! Map<String, dynamic> ||
          data['forecast'] is! List ||
          (data['forecast'] as List).any(
            (day) => day is! Map<String, dynamic>,
          )) {
        throw const FormatException('Invalid weather data');
      }
      if (!mounted) return;
      setState(() {
        _sample = data;
        if (data['state'] == 'STALE') {
          _notice =
              'The provider could not refresh this area. Showing saved weather.';
        }
      });
    } catch (error) {
      if (!mounted) return;
      final message = switch (error) {
        ServerException(code: 'WEATHER_RATE_LIMIT') =>
          'Weather requests are temporarily limited.',
        ServerException(code: 'INVALID_WEATHER_RESPONSE') ||
        FormatException() =>
          'The provider returned an invalid weather response.',
        ServerException(statusCode: 504) =>
          'The weather provider request timed out.',
        _ => alertFailureMessage(error).replaceAll('alert', 'weather'),
      };
      setState(() {
        if (isAlertAccessFailure(error)) _sample = null;
        _notice = _sample == null ? message : '$message Showing saved weather.';
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final busy = _loading || _locating;
    final sample = _sample;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Local weather'),
        actions: [
          IconButton(
            tooltip: 'Refresh weather',
            icon: const Icon(Icons.refresh),
            onPressed: busy || _point == null ? null : _refresh,
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text(
            'Choose an area for model-based weather conditions and a three-day forecast.',
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: busy ? null : _useDeviceLocation,
            icon: const Icon(Icons.my_location),
            label: const Text('Use current location'),
          ),
          ExpansionTile(
            title: const Text('Enter coordinates'),
            children: [
              Form(
                key: _manualForm,
                child: Column(
                  children: [
                    _coordinate(_latitude, 'Latitude', 90),
                    const SizedBox(height: 8),
                    _coordinate(_longitude, 'Longitude', 180),
                    const SizedBox(height: 8),
                    FilledButton(
                      onPressed: busy
                          ? null
                          : () {
                              if (_manualForm.currentState?.validate() !=
                                  true) {
                                return;
                              }
                              _lookup(
                                double.parse(_latitude.text),
                                double.parse(_longitude.text),
                                'Manually selected area',
                              );
                            },
                      child: const Text('Show area forecast'),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (busy) const LinearProgressIndicator(),
          if (_notice != null)
            Semantics(
              liveRegion: true,
              child: ListTile(
                leading: const Icon(Icons.info_outline),
                title: Text(_notice!),
                trailing: _point == null
                    ? null
                    : TextButton(
                        onPressed: busy ? null : _refresh,
                        child: const Text('Retry'),
                      ),
              ),
            ),
          if (sample != null) ..._forecastWidgets(sample),
        ],
      ),
    );
  }

  Widget _coordinate(
    TextEditingController controller,
    String name,
    int limit,
  ) => TextFormField(
    controller: controller,
    maxLength: 16,
    decoration: InputDecoration(labelText: name, counterText: ''),
    keyboardType: const TextInputType.numberWithOptions(
      decimal: true,
      signed: true,
    ),
    validator: (text) {
      final value = double.tryParse(text ?? '');
      return value != null && value.isFinite && value.abs() <= limit
          ? null
          : 'Enter a value from -$limit to $limit';
    },
  );

  List<Widget> _forecastWidgets(Map<String, dynamic> sample) {
    final current = sample['current'] as Map<String, dynamic>;
    final fetched = DateTime.tryParse(sample['retrievedAt'] as String);
    final valid = DateTime.tryParse(current['validAt']?.toString() ?? '');
    final now = DateTime.now();
    final stale =
        sample['state'] == 'STALE' ||
        (fetched != null &&
            now.difference(fetched) >= const Duration(minutes: 15)) ||
        (valid != null && now.difference(valid) >= const Duration(hours: 1));
    return [
      const SizedBox(height: 16),
      Text(
        stale ? 'Saved weather · Stale' : 'Current conditions',
        style: Theme.of(context).textTheme.titleLarge,
      ),
      if (_area != null) Text(_area!),
      Text('Source · ${sample['source']}'),
      if (fetched != null)
        Text('Last updated · ${DateTimeUtils.formatForDisplay(fetched)}'),
      if (valid != null)
        Text('Model time · ${DateTimeUtils.formatForDisplay(valid)}'),
      const SizedBox(height: 12),
      if (_condition(current['weatherCode']) case final condition?)
        Text(condition),
      if (current['temperatureC'] case final num value)
        Text('Temperature · $value °C'),
      if (current['humidityPercent'] case final num value)
        Text('Humidity · $value%'),
      if (current['windKmh'] case final num value)
        Text('Wind speed · $value km/h'),
      if (current['precipitationMm'] case final num value)
        Text('Precipitation · $value mm'),
      if ((sample['forecast'] as List).isNotEmpty) ...[
        const SizedBox(height: 16),
        Text(
          'Daily forecast (UTC)',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        for (final Map<String, dynamic> day in sample['forecast'] as List)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(day['day']?.toString() ?? 'Forecast'),
            subtitle: Text(
              [
                ?_condition(day['weatherCode']),
                if (day['minC'] case final num value) 'Low $value °C',
                if (day['maxC'] case final num value) 'High $value °C',
                if (day['precipitationMm'] case final num value)
                  '$value mm precipitation',
              ].join(' · '),
            ),
          ),
      ],
    ];
  }

  String? _condition(Object? code) => switch (code) {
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

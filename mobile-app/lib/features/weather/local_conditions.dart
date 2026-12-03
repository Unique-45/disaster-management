import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/widgets/area_lookup.dart';
import '../../data/remote/api_client.dart';
import '../../services/location_service.dart';
import '../alerts/published_alerts.dart';
import 'nearby_place_names.dart';

class LocalConditions extends ChangeNotifier with WidgetsBindingObserver {
  LocalConditions(this._api);

  final ApiClient _api;
  late final SharedPreferencesAsync _preferences = SharedPreferencesAsync();
  static const _areaKey = 'citizen.manualWeatherArea';
  static const _sampleKey = 'citizen.weatherSample';

  AreaPoint? point;
  String? area;
  String? placeName;
  Map<String, dynamic>? forecast;
  List<Map<String, dynamic>> warnings = const [];
  DateTime? checkedWarningsAt;
  String? weatherError;
  String? warningError;
  bool refreshing = false;

  bool _disposed = false;
  Timer? _timer;
  Future<void>? _pending;
  int _revision = 0;
  int _areaRevision = 0;
  bool _running = false;

  Map<String, dynamic>? get usableForecast {
    final saved = forecast;
    if (saved == null) return null;
    final now = DateTime.now();
    final retrieved = DateTime.parse(saved['retrievedAt'] as String);
    final valid = DateTime.parse(saved['current']['validAt'] as String);
    return now.difference(retrieved) < const Duration(hours: 3) &&
            now.difference(valid) < const Duration(hours: 6)
        ? saved
        : null;
  }

  bool get forecastStale {
    final saved = usableForecast;
    if (saved == null || saved['state'] == 'STALE') return true;
    final now = DateTime.now();
    return now.difference(DateTime.parse(saved['retrievedAt'] as String)) >=
            const Duration(minutes: 15) ||
        now.difference(DateTime.parse(saved['current']['validAt'] as String)) >=
            const Duration(minutes: 30);
  }

  bool get warningsCurrent =>
      warningError == null &&
      checkedWarningsAt != null &&
      DateTime.now().difference(checkedWarningsAt!) <
          const Duration(minutes: 6);

  Iterable<Map<String, dynamic>> get activeWarnings => warnings.where(
    (row) =>
        row['status'] == 'PUBLISHED' &&
        DateTime.parse(row['expiresAt'] as String).isAfter(DateTime.now()),
  );

  String get areaLabel {
    final location = point;
    if (location == null) return 'Weather area unavailable';
    final heading = placeName == null ? area : 'Near $placeName';
    return '$heading · ${location.latitude.toStringAsFixed(2)}, ${location.longitude.toStringAsFixed(2)}';
  }

  Future<void> start(LocationService locations) async {
    if (_running) return;
    _running = true;
    WidgetsBinding.instance.addObserver(this);
    _timer = Timer.periodic(const Duration(minutes: 5), (_) => refresh());
    final revision = _revision;
    final saved = await _read(_areaKey);
    if (_disposed || revision != _revision) return;
    final selected = _parsePoint(saved);
    if (selected != null) {
      await select(selected, 'Saved area');
      return;
    }
    final automaticRevision = _revision;
    try {
      var status = await locations.checkPermission();
      if (status == LocationPermissionStatus.denied ||
          status == LocationPermissionStatus.unavailable) {
        status = await locations.requestPermission();
      }
      if (status != LocationPermissionStatus.granted) return;
      final fix = await locations.getCurrentLocation();
      if (!_disposed &&
          automaticRevision == _revision &&
          fix?.isCurrent == true) {
        await select((
          latitude: fix!.latitude,
          longitude: fix.longitude,
        ), 'Near device location');
      }
    } catch (_) {
      // Platform permission and timeout guidance is available on the location controls.
    }
  }

  static AreaPoint roundArea(AreaPoint area) => (
    latitude: double.parse(area.latitude.toStringAsFixed(2)),
    longitude: double.parse(area.longitude.toStringAsFixed(2)),
  );

  Future<void> select(
    AreaPoint chosen,
    String label, {
    bool remember = false,
    bool forgetSavedArea = false,
  }) async {
    if (_disposed) return;
    final rounded = roundArea(chosen);
    final revision = ++_revision;
    if (rounded != point) {
      _areaRevision++;
      placeName = null;
      forecast = null;
      warnings = const [];
      checkedWarningsAt = null;
      weatherError = null;
      warningError = null;
      _pending = null;
      refreshing = false;
    }
    point = rounded;
    area = label;
    _notify();
    if (placeName == null) unawaited(_nameArea(rounded, _areaRevision));
    if (remember) unawaited(_write(_areaKey, _coordinates(rounded)));
    if (forgetSavedArea) unawaited(_forgetSavedArea());

    if (forecast == null) {
      final saved = await _read(_sampleKey);
      if (_disposed || revision != _revision) return;
      if (_parsePoint(saved?['point']) == rounded) {
        forecast ??= _parseForecast(saved?['forecast']);
        _notify();
      }
    }
    await refresh();
  }

  Future<void> _nameArea(AreaPoint point, int revision) async {
    final name = await NearbyPlaceNames.find(point);
    if (_disposed || revision != _areaRevision || name == null) return;
    placeName = name;
    _notify();
  }

  Future<void> refresh() {
    final area = point;
    if (_disposed || area == null) return Future.value();
    final revision = _areaRevision;
    return _pending ??= _refresh(area, revision).whenComplete(() {
      if (!_disposed && revision == _areaRevision) {
        _pending = null;
        refreshing = false;
        _notify();
      }
    });
  }

  Future<void> _refresh(AreaPoint area, int revision) async {
    refreshing = true;
    _notify();
    await Future.wait([
      _loadForecast(area, revision),
      if (_running && _api.authToken != null) _loadWarnings(area, revision),
    ]);
  }

  Future<void> _loadForecast(AreaPoint area, int revision) async {
    try {
      final response = await _api.post(
        '/api/v1/weather/current',
        body: _coordinates(area),
      );
      final data = _parseForecast(response['data']);
      if (response['success'] != true || data == null) {
        throw const FormatException('Invalid forecast');
      }
      if (_disposed || revision != _areaRevision) return;
      forecast = data;
      weatherError = data['failureCode'] == null
          ? null
          : 'Provider refresh failed. Showing saved weather.';
      if (_running) {
        unawaited(
          _write(_sampleKey, {'point': _coordinates(area), 'forecast': data}),
        );
      }
    } catch (_) {
      if (_disposed || revision != _areaRevision) return;
      final saved = usableForecast;
      if (saved != null) forecast = {...saved, 'state': 'STALE'};
      weatherError = saved == null
          ? 'Weather is temporarily unavailable.'
          : 'Weather could not refresh. Showing saved weather.';
    }
    _notify();
  }

  Future<void> _loadWarnings(AreaPoint area, int revision) async {
    try {
      final response = await _api.post(
        '/api/v1/disaster-alerts/feed',
        body: _coordinates(area),
      );
      final rows = readPublishedAlerts(response);
      if (_disposed || revision != _areaRevision) return;
      warnings = List.unmodifiable(rows);
      checkedWarningsAt = DateTime.now();
      warningError = null;
    } catch (_) {
      if (_disposed || revision != _areaRevision) return;
      warningError = 'Published alerts could not be refreshed.';
    }
    _notify();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        (forecastStale || !warningsCurrent)) {
      unawaited(refresh());
    }
  }

  Future<Map<String, dynamic>?> _read(String key) async {
    if (!_running) return null;
    try {
      final text = await _preferences.getString(key);
      return text == null ? null : jsonDecode(text) as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }

  Future<void> _forgetSavedArea() async {
    try {
      await _preferences.remove(_areaKey);
    } catch (_) {
      // Current location still applies for this session.
    }
  }

  Future<void> _write(String key, Map<String, dynamic> value) async {
    try {
      await _preferences.setString(key, jsonEncode(value));
    } catch (_) {
      // The session cache remains usable if device storage is unavailable.
    }
  }

  Map<String, double> _coordinates(AreaPoint point) => {
    'latitude': point.latitude,
    'longitude': point.longitude,
  };

  AreaPoint? _parsePoint(Object? value) {
    if (value is! Map ||
        value['latitude'] is! num ||
        value['longitude'] is! num) {
      return null;
    }
    final lat = (value['latitude'] as num).toDouble();
    final lon = (value['longitude'] as num).toDouble();
    return lat.isFinite && lon.isFinite && lat.abs() <= 90 && lon.abs() <= 180
        ? (latitude: lat, longitude: lon)
        : null;
  }

  Map<String, dynamic>? _parseForecast(Object? data) {
    if (data is! Map<String, dynamic> ||
        !const {'CURRENT', 'STALE'}.contains(data['state']) ||
        data['source'] is! String ||
        data['retrievedAt'] is! String ||
        DateTime.tryParse(data['retrievedAt'] as String) == null ||
        data['current'] is! Map<String, dynamic> ||
        data['current']['validAt'] is! String ||
        DateTime.tryParse(data['current']['validAt'] as String) == null ||
        data['forecast'] is! List ||
        (data['forecast'] as List).any(
          (day) =>
              day is! Map<String, dynamic> ||
              (day['day'] != null && day['day'] is! String),
        )) {
      return null;
    }
    return data;
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    if (_running) WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    super.dispose();
  }
}

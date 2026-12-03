import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../data/repositories/emergency_repository.dart';
import '../../data/repositories/route_repository.dart';
import '../../models/emergency.dart';
import '../../models/location_snapshot.dart';
import '../../models/route_result.dart';
import '../../models/sync_state.dart';
import '../../services/location_service.dart';

class MapController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  final RouteRepository _routeRepo;
  final LocationService _locationService;
  final bool routesEnabled;

  LocationSnapshot? _userLocation;
  List<EmergencyReport> _incidents = [];
  RouteResult? _currentRoute;
  Timer? _routeExpiry;
  Future<void>? _mapLoad;
  bool _disposed = false;
  bool _isLoading = false;
  bool _isRefreshingLocation = false;
  String? _errorMessage;
  String? _locationStatusMessage;
  LocationPermissionStatus _permissionStatus = LocationPermissionStatus.denied;

  MapController({
    required EmergencyRepository emergencyRepository,
    required RouteRepository routeRepository,
    required LocationService locationService,
    this.routesEnabled = true,
  }) : _emergencyRepo = emergencyRepository,
       _routeRepo = routeRepository,
       // ignore: prefer_initializing_formals
       _locationService = locationService {
    loadMapData(requestPermissionIfNeeded: routesEnabled);
  }

  LocationSnapshot? get userLocation => _userLocation;
  List<EmergencyReport> get incidents => _incidents;
  RouteResult? get currentRoute => _currentRoute;
  bool get isLoading => _isLoading;
  bool get isRefreshingLocation => _isRefreshingLocation;
  String? get errorMessage => _errorMessage;
  String? get locationStatusMessage => _locationStatusMessage;
  LocationPermissionStatus get permissionStatus => _permissionStatus;

  /// Explicit indicators for location accuracy & origin per specifications
  bool get hasCurrentGpsLocation =>
      _userLocation != null &&
      _userLocation!.isCurrent &&
      _userLocation!.source == LocationSource.gps;

  bool get hasLastKnownLocation =>
      _userLocation != null && !_userLocation!.isCurrent;

  bool get isLocationUnavailable => _userLocation == null;

  /// Loads map data, checks/requests location permissions, fetches device GPS,
  /// and calculates routes based strictly on live device coordinates.
  Future<void> loadMapData({bool requestPermissionIfNeeded = true}) {
    if (_disposed) return Future.value();
    return _mapLoad ??= _loadMapData(
      requestPermissionIfNeeded,
    ).whenComplete(() => _mapLoad = null);
  }

  Future<void> _loadMapData(bool requestPermissionIfNeeded) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      await Future.wait([
        _syncDeviceLocation(
          requestPermissionIfNeeded: requestPermissionIfNeeded,
        ).catchError((Object _) {
          _locationStatusMessage = 'Device location is unavailable.';
        }),
        _loadOverlays(),
      ]);
      await _loadRoute();
    } finally {
      _isLoading = false;
      if (!_disposed) notifyListeners();
    }
  }

  Future<void> _loadOverlays() async {
    try {
      _incidents = await _emergencyRepo.getNearbyIncidents();
    } catch (_) {
      _errorMessage = 'Report markers could not be refreshed.';
    }
    if (!_disposed) notifyListeners();
  }

  Future<void> _loadRoute() async {
    final origin = _userLocation;
    _setRoute(null);
    if (!routesEnabled || !hasCurrentGpsLocation || origin == null) return;
    final target = _incidents
        .where((incident) => incident.location != null)
        .firstOrNull
        ?.location;
    if (target == null) return;
    try {
      _setRoute(
        await _routeRepo.getRoute(
          originLat: origin.latitude,
          originLng: origin.longitude,
          destLat: target.latitude,
          destLng: target.longitude,
        ),
      );
    } catch (_) {
      _errorMessage = 'Route information could not be refreshed.';
    }
  }

  /// Internal helper to synchronize GPS coordinates and handle all permission/service states
  Future<void> _syncDeviceLocation({
    bool requestPermissionIfNeeded = true,
  }) async {
    // 1. Check if location services (GPS hardware) are enabled
    final isServiceEnabled = await _locationService.isLocationServiceEnabled();
    if (!isServiceEnabled) {
      _permissionStatus = LocationPermissionStatus.servicesDisabled;
      _locationStatusMessage =
          'Location services are disabled. Please turn on GPS in device settings.';
      _userLocation = await _locationService.getLastKnownLocation();
      return;
    }

    // 2. Check current permission status
    var status = await _locationService.checkPermission();
    if ((status == LocationPermissionStatus.denied ||
            status == LocationPermissionStatus.unavailable) &&
        requestPermissionIfNeeded) {
      status = await _locationService.requestPermission();
    }
    _permissionStatus = status;

    // 3. Process permission state
    switch (_permissionStatus) {
      case LocationPermissionStatus.granted:
        try {
          final liveLocation = await _locationService.getCurrentLocation(
            timeout: const Duration(seconds: 8),
          );

          if (liveLocation != null) {
            _userLocation = liveLocation;
            final acc = liveLocation.accuracyMeters != null
                ? ' (±${liveLocation.accuracyMeters!.toStringAsFixed(1)}m)'
                : '';
            _locationStatusMessage = 'Current GPS fix active$acc';
          } else {
            // Live GPS timed out or unavailable; check for last-known
            final lastKnown = await _locationService.getLastKnownLocation();
            if (lastKnown != null) {
              _userLocation = lastKnown;
              _locationStatusMessage =
                  'GPS fix timed out. Using last-known location (${lastKnown.ageDescription}).';
            } else {
              _userLocation = null;
              _locationStatusMessage =
                  'GPS fix timed out. No cached coordinates available.';
            }
          }
        } on TimeoutException {
          final lastKnown = await _locationService.getLastKnownLocation();
          if (lastKnown != null) {
            _userLocation = lastKnown;
            _locationStatusMessage =
                'GPS fix timed out. Using last-known location (${lastKnown.ageDescription}).';
          } else {
            _userLocation = null;
            _locationStatusMessage =
                'GPS request timed out. Location unavailable.';
          }
        }
        break;

      case LocationPermissionStatus.denied:
        _userLocation = await _locationService.getLastKnownLocation();
        _locationStatusMessage =
            'Location permission denied. Map displayed without live GPS.';
        break;

      case LocationPermissionStatus.permanentlyDenied:
        _userLocation = await _locationService.getLastKnownLocation();
        _locationStatusMessage =
            'Location permission permanently denied. Enable permissions in App Settings.';
        break;

      case LocationPermissionStatus.servicesDisabled:
        _userLocation = await _locationService.getLastKnownLocation();
        _locationStatusMessage =
            'Location services disabled. Turn on device GPS.';
        break;

      case LocationPermissionStatus.timeout:
        _userLocation = await _locationService.getLastKnownLocation();
        _locationStatusMessage = 'GPS signal timed out.';
        break;

      case LocationPermissionStatus.unavailable:
        _userLocation = await _locationService.getLastKnownLocation();
        _locationStatusMessage = 'Location hardware unavailable.';
        break;
    }
  }

  /// Triggers a live GPS refresh when the user taps the refresh action
  Future<void> refreshLocation() async {
    _isRefreshingLocation = true;
    _errorMessage = null;
    notifyListeners();

    try {
      await loadMapData();
    } finally {
      _isRefreshingLocation = false;
      if (!_disposed) notifyListeners();
    }
  }

  void _setRoute(RouteResult? route) {
    if (_disposed) return;
    _routeExpiry?.cancel();
    _currentRoute = route;
    final expiry = route?.validUntil;
    if (route == null || expiry == null) return;

    final remaining = expiry.difference(DateTime.now());
    void expire() {
      _currentRoute = RouteResult(
        requestId: route.requestId,
        status: RouteStatus.staleData,
        algorithm: route.algorithm,
        generatedAt: route.generatedAt,
        dataFreshness: FreshnessState.expired,
        distanceMeters: 0,
        estimatedDurationSeconds: 0,
        blockedEdgesExcluded: false,
      );
      notifyListeners();
    }

    if (remaining <= Duration.zero) {
      expire();
    } else {
      _routeExpiry = Timer(remaining, expire);
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _routeExpiry?.cancel();
    super.dispose();
  }

  Future<void> requestLocationPermission() async {
    await refreshLocation();
  }

  Future<bool> openAppSettings() async {
    return await _locationService.openAppSettings();
  }

  Future<bool> openLocationSettings() async {
    return await _locationService.openLocationSettings();
  }

  Future<void> recalculateRoute() async {
    await refreshLocation();
  }
}

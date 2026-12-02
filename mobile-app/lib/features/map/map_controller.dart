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
    loadMapData(requestPermissionIfNeeded: true);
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
  Future<void> loadMapData({bool requestPermissionIfNeeded = true}) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      await _syncDeviceLocation(
        requestPermissionIfNeeded: requestPermissionIfNeeded,
      );
      _incidents = await _emergencyRepo.getNearbyIncidents();

      // Calculate dynamic route only when valid coordinates exist
      if (routesEnabled && _userLocation != null && _incidents.isNotEmpty) {
        EmergencyReport? target;
        for (final incident in _incidents) {
          if (incident.location != null) {
            target = incident;
            break;
          }
        }

        if (target != null && target.location != null) {
          _setRoute(
            await _routeRepo.getRoute(
              originLat: _userLocation!.latitude,
              originLng: _userLocation!.longitude,
              destLat: target.location!.latitude,
              destLng: target.location!.longitude,
            ),
          );
        } else {
          _setRoute(null);
        }
      } else {
        _setRoute(null);
      }
    } catch (e) {
      _errorMessage = 'Failed to load map overlays and route data.';
    } finally {
      _isLoading = false;
      if (!_disposed) notifyListeners();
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
    if (status == LocationPermissionStatus.denied &&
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
      await _syncDeviceLocation(requestPermissionIfNeeded: true);

      // Recalculate route with updated live coordinates
      if (routesEnabled && _userLocation != null && _incidents.isNotEmpty) {
        EmergencyReport? target;
        for (final incident in _incidents) {
          if (incident.location != null) {
            target = incident;
            break;
          }
        }

        if (target != null && target.location != null) {
          _setRoute(
            await _routeRepo.getRoute(
              originLat: _userLocation!.latitude,
              originLng: _userLocation!.longitude,
              destLat: target.location!.latitude,
              destLng: target.location!.longitude,
            ),
          );
        } else {
          _setRoute(null);
        }
      } else {
        _setRoute(null);
      }
    } catch (e) {
      _errorMessage = 'Failed to refresh GPS coordinates and route.';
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
    await _locationService.requestPermission();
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

  int get mappedHazardCount =>
      _incidents.where((incident) => incident.location != null).length;

  Future<void> setManualLocation(double latitude, double longitude) async {
    _userLocation = LocationSnapshot(
      latitude: latitude,
      longitude: longitude,
      capturedAt: DateTime.now(),
      source: LocationSource.manual,
      isCurrent: false,
    );
    _locationStatusMessage =
        'Using manually selected location (${latitude.toStringAsFixed(4)}, ${longitude.toStringAsFixed(4)}).';
    if (routesEnabled && _incidents.isNotEmpty) {
      EmergencyReport? target;
      for (final incident in _incidents) {
        if (incident.location != null) {
          target = incident;
          break;
        }
      }
      if (target != null && target.location != null) {
        _setRoute(
          await _routeRepo.getRoute(
            originLat: latitude,
            originLng: longitude,
            destLat: target.location!.latitude,
            destLng: target.location!.longitude,
          ),
        );
      }
    }
    if (!_disposed) notifyListeners();
  }

  Future<void> routeToIncident(EmergencyReport target) async {
    if (!routesEnabled || _userLocation == null || target.location == null) {
      return;
    }
    _isRefreshingLocation = true;
    notifyListeners();
    try {
      _setRoute(
        await _routeRepo.getRoute(
          originLat: _userLocation!.latitude,
          originLng: _userLocation!.longitude,
          destLat: target.location!.latitude,
          destLng: target.location!.longitude,
        ),
      );
    } finally {
      _isRefreshingLocation = false;
      if (!_disposed) notifyListeners();
    }
  }
}

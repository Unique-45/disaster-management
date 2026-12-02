import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

import '../models/location_snapshot.dart';

enum LocationPermissionStatus {
  granted,
  denied,
  permanentlyDenied,
  servicesDisabled,
  timeout,
  unavailable;

  String get userLabel => switch (this) {
    LocationPermissionStatus.granted => 'Permission Granted',
    LocationPermissionStatus.denied => 'Permission Denied',
    LocationPermissionStatus.permanentlyDenied => 'Permission Permanently Denied',
    LocationPermissionStatus.servicesDisabled => 'Location Services Disabled',
    LocationPermissionStatus.timeout => 'Location Request Timed Out',
    LocationPermissionStatus.unavailable => 'Location Unavailable',
  };
}

abstract class LocationService {
  static bool isValidCoordinate(double latitude, double longitude) {
    if (!latitude.isFinite || !longitude.isFinite) return false;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return false;
    }
    if (latitude.abs() < 1e-6 && longitude.abs() < 1e-6) return false;
    return true;
  }

  Future<bool> isLocationServiceEnabled();
  Future<LocationPermissionStatus> checkPermission();
  Future<LocationPermissionStatus> requestPermission();
  Future<LocationSnapshot?> getCurrentLocation({
    Duration timeout = const Duration(seconds: 10),
  });
  Future<LocationSnapshot?> getLastKnownLocation();
  Stream<LocationSnapshot> positionStream({int distanceFilterMeters = 25});
  Future<bool> openAppSettings();
  Future<bool> openLocationSettings();
}

/// Device location service using official geolocator plugin.
/// Queries physical GPS hardware, handles runtime permissions, and inspects system location services.
class DeviceLocationService implements LocationService {
  LocationSnapshot? _cachedLastKnown;

  @override
  Future<bool> isLocationServiceEnabled() async {
    try {
      return await Geolocator.isLocationServiceEnabled();
    } catch (e) {
      debugPrint('Error checking location service status: $e');
      return false;
    }
  }

  @override
  Future<LocationPermissionStatus> checkPermission() async {
    try {
      final isEnabled = await isLocationServiceEnabled();
      if (!isEnabled) {
        return LocationPermissionStatus.servicesDisabled;
      }
      final permission = await Geolocator.checkPermission();
      return _mapPermission(permission);
    } catch (e) {
      debugPrint('Error checking location permission: $e');
      return LocationPermissionStatus.unavailable;
    }
  }

  @override
  Future<LocationPermissionStatus> requestPermission() async {
    try {
      final isEnabled = await isLocationServiceEnabled();
      if (!isEnabled) {
        return LocationPermissionStatus.servicesDisabled;
      }
      final permission = await Geolocator.requestPermission();
      return _mapPermission(permission);
    } catch (e) {
      debugPrint('Error requesting location permission: $e');
      return LocationPermissionStatus.unavailable;
    }
  }

  @override
  Future<LocationSnapshot?> getCurrentLocation({
    Duration timeout = const Duration(seconds: 10),
  }) async {
    try {
      final isEnabled = await isLocationServiceEnabled();
      if (!isEnabled) {
        return null;
      }

      final permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return null;
      }

      final position = await Geolocator.getCurrentPosition(
        locationSettings: LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: timeout,
        ),
      );

      if (!LocationService.isValidCoordinate(
        position.latitude,
        position.longitude,
      )) {
        return null;
      }

      final snapshot = LocationSnapshot(
        latitude: position.latitude,
        longitude: position.longitude,
        accuracyMeters: position.accuracy,
        capturedAt: position.timestamp,
        source: LocationSource.gps,
        isCurrent: true,
      );
      _cachedLastKnown = snapshot;
      return snapshot;
    } on TimeoutException {
      debugPrint('DeviceLocationService: GPS fix timed out after $timeout');
      return null;
    } catch (e) {
      debugPrint('DeviceLocationService: Error getting current position: $e');
      return null;
    }
  }

  @override
  Future<LocationSnapshot?> getLastKnownLocation() async {
    try {
      final position = await Geolocator.getLastKnownPosition();
      if (position != null &&
          LocationService.isValidCoordinate(
            position.latitude,
            position.longitude,
          )) {
        return LocationSnapshot(
          latitude: position.latitude,
          longitude: position.longitude,
          accuracyMeters: position.accuracy,
          capturedAt: position.timestamp,
          source: LocationSource.lastKnown,
          isCurrent: false, // Explicitly false per spec: last-known is never labeled current GPS
        );
      }
      if (_cachedLastKnown != null &&
          LocationService.isValidCoordinate(
            _cachedLastKnown!.latitude,
            _cachedLastKnown!.longitude,
          )) {
        return LocationSnapshot(
          latitude: _cachedLastKnown!.latitude,
          longitude: _cachedLastKnown!.longitude,
          accuracyMeters: _cachedLastKnown!.accuracyMeters,
          capturedAt: _cachedLastKnown!.capturedAt,
          source: LocationSource.lastKnown,
          isCurrent: false,
        );
      }
      return null;
    } catch (e) {
      debugPrint('DeviceLocationService: Error getting last known position: $e');
      return null;
    }
  }

  @override
  Stream<LocationSnapshot> positionStream({int distanceFilterMeters = 25}) {
    return Geolocator.getPositionStream(
      locationSettings: LocationSettings(
        accuracy: LocationAccuracy.high,
        distanceFilter: distanceFilterMeters,
      ),
    )
        .where(
          (pos) => LocationService.isValidCoordinate(pos.latitude, pos.longitude),
        )
        .map((pos) {
          final snapshot = LocationSnapshot(
            latitude: pos.latitude,
            longitude: pos.longitude,
            accuracyMeters: pos.accuracy,
            capturedAt: pos.timestamp,
            source: LocationSource.gps,
            isCurrent: true,
          );
          _cachedLastKnown = snapshot;
          return snapshot;
        });
  }

  @override
  Future<bool> openAppSettings() async {
    try {
      return await Geolocator.openAppSettings();
    } catch (_) {
      return false;
    }
  }

  @override
  Future<bool> openLocationSettings() async {
    try {
      return await Geolocator.openLocationSettings();
    } catch (_) {
      return false;
    }
  }

  LocationPermissionStatus _mapPermission(LocationPermission permission) {
    return switch (permission) {
      LocationPermission.always ||
      LocationPermission.whileInUse => LocationPermissionStatus.granted,
      LocationPermission.denied => LocationPermissionStatus.denied,
      LocationPermission.deniedForever =>
        LocationPermissionStatus.permanentlyDenied,
      LocationPermission.unableToDetermine =>
        LocationPermissionStatus.unavailable,
    };
  }
}

/// Simulated device location service for development, offline simulation, and automated testing.
class MockLocationService implements LocationService {
  LocationPermissionStatus _status = LocationPermissionStatus.granted;
  bool _serviceEnabled = true;
  bool _simulateTimeout = false;
  LocationSnapshot? _mockCurrentLocation;
  LocationSnapshot? _lastKnown;

  void setPermissionStatus(LocationPermissionStatus status) {
    _status = status;
  }

  void setServiceEnabled(bool enabled) {
    _serviceEnabled = enabled;
  }

  void setSimulateTimeout(bool timeout) {
    _simulateTimeout = timeout;
  }

  void setMockLocation(LocationSnapshot? location) {
    _mockCurrentLocation = location;
  }

  void setLastKnownLocation(LocationSnapshot? location) {
    _lastKnown = location;
  }

  @override
  Future<bool> isLocationServiceEnabled() async {
    return _serviceEnabled;
  }

  @override
  Future<LocationPermissionStatus> checkPermission() async {
    if (!_serviceEnabled) {
      return LocationPermissionStatus.servicesDisabled;
    }
    return _status;
  }

  @override
  Future<LocationPermissionStatus> requestPermission() async {
    if (!_serviceEnabled) {
      return LocationPermissionStatus.servicesDisabled;
    }
    return _status;
  }

  @override
  Future<LocationSnapshot?> getCurrentLocation({
    Duration timeout = const Duration(seconds: 10),
  }) async {
    if (_simulateTimeout) {
      throw TimeoutException('Simulated GPS timeout', timeout);
    }
    if (!_serviceEnabled || _status != LocationPermissionStatus.granted) {
      return null;
    }
    if (_mockCurrentLocation != null) {
      _lastKnown = _mockCurrentLocation;
      return _mockCurrentLocation;
    }
    // Default simulated coordinates for test suite / mock mode
    final loc = LocationSnapshot(
      latitude: 28.6139,
      longitude: 77.2090,
      accuracyMeters: 12.5,
      capturedAt: DateTime.now(),
      source: LocationSource.gps,
      isCurrent: true,
    );
    _lastKnown = loc;
    return loc;
  }

  @override
  Future<LocationSnapshot?> getLastKnownLocation() async {
    if (_lastKnown != null) {
      return LocationSnapshot(
        latitude: _lastKnown!.latitude,
        longitude: _lastKnown!.longitude,
        accuracyMeters: _lastKnown!.accuracyMeters,
        capturedAt: _lastKnown!.capturedAt,
        source: LocationSource.lastKnown,
        isCurrent: false, // Explicitly marked as not current per spec
      );
    }
    return null;
  }

  @override
  Stream<LocationSnapshot> positionStream({int distanceFilterMeters = 25}) =>
      const Stream.empty();

  @override
  Future<bool> openAppSettings() async => true;

  @override
  Future<bool> openLocationSettings() async => true;
}

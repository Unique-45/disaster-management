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
    LocationPermissionStatus.permanentlyDenied =>
      'Permission Permanently Denied',
    LocationPermissionStatus.servicesDisabled => 'Location Services Disabled',
    LocationPermissionStatus.timeout => 'Location Request Timed Out',
    LocationPermissionStatus.unavailable => 'Location Unavailable',
  };
}

abstract class LocationService {
  Future<bool> isLocationServiceEnabled();
  Future<LocationPermissionStatus> checkPermission();
  Future<LocationPermissionStatus> requestPermission();
  Future<LocationSnapshot?> getCurrentLocation({
    Duration timeout = const Duration(seconds: 10),
  });
  Future<LocationSnapshot?> getLastKnownLocation();
  Future<bool> openAppSettings();
  Future<bool> openLocationSettings();
}

/// Device location service using official geolocator plugin.
/// Queries physical GPS hardware, handles runtime permissions, and inspects system location services.
class DeviceLocationService implements LocationService {
  LocationSnapshot? _cachedLastKnown;
  Future<LocationSnapshot>? _pendingFix;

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
      if (kIsWeb) {
        // Reading browser permission can return "unknown". Requesting a fix
        // lets the browser prompt and avoids throwing away the first position.
        await _position(const Duration(seconds: 15));
        return LocationPermissionStatus.granted;
      }
      final isEnabled = await isLocationServiceEnabled();
      if (!isEnabled) {
        return LocationPermissionStatus.servicesDisabled;
      }
      final permission = await Geolocator.requestPermission();
      return _mapPermission(permission);
    } on PermissionDeniedException {
      return LocationPermissionStatus.denied;
    } on TimeoutException {
      return LocationPermissionStatus.timeout;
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

      if (!kIsWeb) {
        final permission = await Geolocator.checkPermission();
        if (permission == LocationPermission.denied ||
            permission == LocationPermission.deniedForever) {
          return null;
        }
      }
      return await _position(timeout);
    } on TimeoutException {
      debugPrint('DeviceLocationService: GPS fix timed out after $timeout');
      return null;
    } catch (e) {
      debugPrint('DeviceLocationService: Error getting current position: $e');
      return null;
    }
  }

  Future<LocationSnapshot> _position(Duration timeout) {
    final cached = _cachedLastKnown;
    final age = cached == null
        ? null
        : DateTime.now().difference(cached.capturedAt);
    if (cached != null &&
        age != null &&
        !age.isNegative &&
        age < const Duration(seconds: 15)) {
      return Future.value(cached);
    }

    // A short presence or weather deadline must not end the shared fix that
    // an explicit report capture is still waiting for.
    final fix = _pendingFix ??= _readPosition(
      const Duration(seconds: 25),
    ).whenComplete(() => _pendingFix = null);
    return fix.timeout(timeout);
  }

  Future<LocationSnapshot> _readPosition(Duration timeout) async {
    final position = await Geolocator.getCurrentPosition(
      locationSettings: LocationSettings(
        accuracy: kIsWeb ? LocationAccuracy.medium : LocationAccuracy.high,
        timeLimit: timeout,
      ),
    ).timeout(timeout);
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
  }

  @override
  Future<LocationSnapshot?> getLastKnownLocation() async {
    if (!kIsWeb) {
      try {
        final position = await Geolocator.getLastKnownPosition();
        if (position != null) {
          return LocationSnapshot(
            latitude: position.latitude,
            longitude: position.longitude,
            accuracyMeters: position.accuracy,
            capturedAt: position.timestamp,
            source: LocationSource.lastKnown,
            isCurrent: false,
          );
        }
      } catch (e) {
        debugPrint('Error getting last known position: $e');
      }
    }
    final cached = _cachedLastKnown;
    return cached == null
        ? null
        : LocationSnapshot(
            latitude: cached.latitude,
            longitude: cached.longitude,
            accuracyMeters: cached.accuracyMeters,
            capturedAt: cached.capturedAt,
            source: LocationSource.lastKnown,
            isCurrent: false,
          );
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
  Future<bool> openAppSettings() async => true;

  @override
  Future<bool> openLocationSettings() async => true;
}

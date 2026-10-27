import '../models/location_snapshot.dart';

enum LocationPermissionStatus {
  granted,
  denied,
  permanentlyDenied,
  servicesDisabled,
}

abstract class LocationService {
  Future<LocationPermissionStatus> checkPermission();
  Future<LocationPermissionStatus> requestPermission();
  Future<LocationSnapshot?> getCurrentLocation();
  Future<LocationSnapshot?> getLastKnownLocation();
}

/// Simulated device location service for development and testing.
/// Can be replaced with geolocator plugin in production.
class MockLocationService implements LocationService {
  LocationPermissionStatus _status = LocationPermissionStatus.granted;
  LocationSnapshot? _lastKnown;

  void setPermissionStatus(LocationPermissionStatus status) {
    _status = status;
  }

  @override
  Future<LocationPermissionStatus> checkPermission() async {
    return _status;
  }

  @override
  Future<LocationPermissionStatus> requestPermission() async {
    return _status;
  }

  @override
  Future<LocationSnapshot?> getCurrentLocation() async {
    if (_status != LocationPermissionStatus.granted) {
      return null;
    }
    // Realistic coordinates (e.g. New Delhi region used in README §6.1 examples)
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
        isCurrent: false, // Explicitly marked as not current per README §6.4
      );
    }
    return null;
  }
}

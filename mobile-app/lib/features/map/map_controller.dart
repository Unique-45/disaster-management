import 'package:flutter/foundation.dart';

import '../../data/repositories/emergency_repository.dart';
import '../../data/repositories/route_repository.dart';
import '../../models/emergency.dart';
import '../../models/location_snapshot.dart';
import '../../models/route_result.dart';
import '../../services/location_service.dart';

class MapController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  final RouteRepository _routeRepo;
  final LocationService _locationService;

  LocationSnapshot? _userLocation;
  List<EmergencyReport> _incidents = [];
  RouteResult? _currentRoute;
  bool _isLoading = false;
  String? _errorMessage;

  MapController({
    required EmergencyRepository emergencyRepository,
    required RouteRepository routeRepository,
    required LocationService locationService,
  }) : _emergencyRepo = emergencyRepository,
       _routeRepo = routeRepository,
       // ignore: prefer_initializing_formals
       _locationService = locationService {
    loadMapData();
  }

  LocationSnapshot? get userLocation => _userLocation;
  List<EmergencyReport> get incidents => _incidents;
  RouteResult? get currentRoute => _currentRoute;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;

  Future<void> loadMapData() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _userLocation = await _locationService.getCurrentLocation();
      _incidents = await _emergencyRepo.getNearbyIncidents();

      // Request a sample dynamic evacuation/safe route per README §11
      if (_userLocation != null && _incidents.isNotEmpty) {
        final target = _incidents.first;
        if (target.location != null) {
          _currentRoute = await _routeRepo.getRoute(
            originLat: _userLocation!.latitude,
            originLng: _userLocation!.longitude,
            destLat: target.location!.latitude,
            destLng: target.location!.longitude,
          );
        }
      }
    } catch (e) {
      _errorMessage = 'Failed to load map overlays and route data.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> recalculateRoute() async {
    await loadMapData();
  }
}

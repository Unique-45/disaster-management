import 'package:flutter/foundation.dart';

import '../../data/repositories/emergency_repository.dart';
import '../../models/emergency.dart';

class NearbyIncidentsController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  List<EmergencyReport> _incidents = [];
  bool _isLoading = false;
  String? _errorMessage;
  DateTime? _lastUpdatedAt;

  NearbyIncidentsController({required EmergencyRepository emergencyRepository})
    : _emergencyRepo = emergencyRepository {
    loadIncidents();
  }

  List<EmergencyReport> get incidents => _incidents;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;
  DateTime? get lastUpdatedAt => _lastUpdatedAt;

  Future<void> loadIncidents() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _incidents = await _emergencyRepo.getNearbyIncidents();
      _lastUpdatedAt = DateTime.now();
    } catch (e) {
      _errorMessage = 'Failed to retrieve nearby incidents.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }
}

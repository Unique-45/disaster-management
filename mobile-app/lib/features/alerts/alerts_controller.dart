import 'package:flutter/foundation.dart';

import '../../data/repositories/alert_repository.dart';
import '../../models/app_alert.dart';

class AlertsController extends ChangeNotifier {
  final AlertRepository _alertRepo;
  List<AppAlert> _alerts = [];
  bool _isLoading = false;
  String? _errorMessage;

  AlertsController({required AlertRepository alertRepository})
    : _alertRepo = alertRepository {
    loadAlerts();
  }

  List<AppAlert> get alerts => _alerts;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;

  Future<void> loadAlerts() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _alerts = await _alertRepo.getAlerts();
    } catch (e) {
      _errorMessage = 'Failed to fetch weather and emergency alerts.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }
}

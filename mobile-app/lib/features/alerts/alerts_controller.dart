import 'package:flutter/foundation.dart';

import '../../data/repositories/alert_repository.dart';
import '../../models/app_alert.dart';
import 'alert_failure.dart';

class AlertsController extends ChangeNotifier {
  final AlertRepository _alertRepo;
  List<AppAlert> _alerts = [];
  bool _isLoading = false;
  String? _errorMessage;
  DateTime? _lastSuccessfulRead;
  bool _disposed = false;

  AlertsController({required AlertRepository alertRepository})
    : _alertRepo = alertRepository {
    loadAlerts();
  }

  List<AppAlert> get alerts => _alerts;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;

  DateTime? get lastSuccessfulRead => _lastSuccessfulRead;
  bool get showingCache =>
      _alerts.isNotEmpty &&
      (_errorMessage != null || _alerts.any((alert) => alert.cachedFeed));

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }

  Future<void> loadAlerts() async {
    if (_isLoading || _disposed) return;
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _alerts = await _alertRepo.getAlerts();
      if (!_alerts.any((alert) => alert.cachedFeed)) {
        _lastSuccessfulRead = DateTime.now();
      }
    } catch (e) {
      _errorMessage = alertFailureMessage(e);
      if (isAlertAccessFailure(e)) {
        _alerts = [];
        _lastSuccessfulRead = null;
      }
    } finally {
      _isLoading = false;
      if (!_disposed) notifyListeners();
    }
  }
}

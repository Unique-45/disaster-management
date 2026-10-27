import 'package:flutter/foundation.dart';

import '../../data/repositories/emergency_repository.dart';
import '../../models/emergency.dart';

class MyReportsController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  List<EmergencyReport> _reports = [];
  bool _isLoading = false;
  String? _errorMessage;

  MyReportsController({required EmergencyRepository emergencyRepository})
    : _emergencyRepo = emergencyRepository {
    loadReports();
  }

  List<EmergencyReport> get reports => _reports;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;

  Future<void> loadReports() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _reports = await _emergencyRepo.getMyReports();
    } catch (e) {
      _errorMessage = 'Failed to load your emergency reports.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> retrySync(String clientReportId) async {
    await _emergencyRepo.retrySyncReport(clientReportId);
    await loadReports();
  }
}

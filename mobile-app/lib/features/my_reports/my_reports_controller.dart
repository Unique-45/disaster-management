import 'package:flutter/foundation.dart';

import '../../core/errors/app_exception.dart';
import '../../data/remote/remote_emergency_repository.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../models/emergency.dart';

class MyReportsController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  List<EmergencyReport> _reports = [];
  bool _isLoading = false;
  bool _reloadRequested = false;
  bool _disposed = false;
  String? _errorMessage;

  MyReportsController({required EmergencyRepository emergencyRepository})
    : _emergencyRepo = emergencyRepository;

  List<EmergencyReport> get reports => _reports;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;

  Future<void> loadReports({bool background = false}) async {
    if (_disposed) return;
    if (_isLoading) {
      if (!background) _reloadRequested = true;
      return;
    }
    _isLoading = true;
    _errorMessage = null;
    if (!background) notifyListeners();

    try {
      final repository = _emergencyRepo;
      _reports = repository is RemoteEmergencyRepository
          ? await repository.getMyReports(requireServerResult: true)
          : await repository.getMyReports();
    } catch (e) {
      if (e case ServerException(statusCode: 401 || 403)) {
        _reports = [];
      } else if (_emergencyRepo case final RemoteEmergencyRepository remote) {
        _reports = {
          for (final report in _reports) report.clientReportId: report,
          for (final report in remote.savedMyReports)
            report.clientReportId: report,
        }.values.toList()..sort((a, b) => b.createdAt.compareTo(a.createdAt));
      }
      _errorMessage = switch (e) {
        ServerException(statusCode: 401 || 403) =>
          'Sign in again to view your reports.',
        NetworkException() ||
        TimeoutException() => 'Could not connect to load your reports.',
        _ => 'Failed to load your emergency reports.',
      };
    } finally {
      _isLoading = false;
      if (!_disposed && _reloadRequested) {
        _reloadRequested = false;
        await loadReports();
      } else if (!_disposed) {
        notifyListeners();
      }
    }
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }

  Future<void> retrySync(String clientReportId) async {
    await _emergencyRepo.retrySyncReport(clientReportId);
    await loadReports();
  }
}

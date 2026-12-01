import 'package:flutter/foundation.dart';

import '../../data/repositories/assistance_repository.dart';
import '../../data/remote/remote_emergency_repository.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../models/assistance_offer.dart';
import '../../models/emergency.dart';

class IncidentDetailsController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  final AssistanceRepository _assistanceRepo;

  EmergencyReport? _incident;
  List<AssistanceOffer> _offers = [];
  bool _isLoading = false;
  bool _disposed = false;
  List<ReportStatusEvent> _history = [];
  bool _historyUnavailable = false;
  bool get showsHistory => _emergencyRepo is RemoteEmergencyRepository;
  bool get historyUnavailable => _historyUnavailable;
  List<ReportStatusEvent> get history => _history;
  String? _errorMessage;

  IncidentDetailsController({
    required EmergencyRepository emergencyRepository,
    required AssistanceRepository assistanceRepository,
  }) : _emergencyRepo = emergencyRepository,
       _assistanceRepo = assistanceRepository;

  EmergencyReport? get incident => _incident;
  List<AssistanceOffer> get offers => _offers;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;

  Future<void> loadDetails(String id) async {
    _isLoading = true;
    _errorMessage = null;
    _history = [];
    _historyUnavailable = false;
    _offers = [];
    notifyListeners();

    try {
      final report = await _emergencyRepo.getReportDetails(id);
      _incident = report;
      if (_emergencyRepo case final RemoteEmergencyRepository remote) {
        final incidentId = report?.incidentId;
        if (incidentId != null) {
          try {
            _history = await remote.getStatusHistory(incidentId);
          } catch (_) {
            _historyUnavailable = true;
          }
        }
      } else if (report != null) {
        _offers = await _assistanceRepo.getOffersForIncident(
          report.incidentId ?? report.clientReportId,
        );
      }
    } catch (e) {
      _errorMessage = 'Could not load incident details.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  @override
  void notifyListeners() {
    if (!_disposed) super.notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}

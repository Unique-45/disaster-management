import 'package:flutter/foundation.dart';

import '../../data/repositories/assistance_repository.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../models/assistance_offer.dart';
import '../../models/emergency.dart';

class IncidentDetailsController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  final AssistanceRepository _assistanceRepo;

  EmergencyReport? _incident;
  List<AssistanceOffer> _offers = [];
  bool _isLoading = false;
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
    notifyListeners();

    try {
      final report = await _emergencyRepo.getReportDetails(id);
      _incident = report;
      if (report != null) {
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
}

import 'package:flutter/foundation.dart';

import '../../data/repositories/assistance_repository.dart';
import '../../data/remote/remote_emergency_repository.dart';
import '../../data/remote/remote_assistance_repository.dart';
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
  bool _offersUnavailable = false;
  bool _updatingOffer = false;
  bool get offersUnavailable => _offersUnavailable;
  bool get updatingOffer => _updatingOffer;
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
    _offersUnavailable = false;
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
      }
      final offerIncident = showsHistory
          ? report?.incidentId
          : (report?.incidentId ?? report?.clientReportId);
      if (offerIncident != null) await _loadOffers(offerIncident);
    } catch (e) {
      _errorMessage = 'Could not load incident details.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> _loadOffers(String incidentId) async {
    try {
      _offers = await _assistanceRepo.getOffersForIncident(incidentId);
      _offersUnavailable = false;
    } catch (_) {
      _offersUnavailable = true;
    }
  }

  Future<void> reviewOffer(String id, String status) async {
    final repository = _assistanceRepo;
    final incidentId = _incident?.incidentId;
    if (_updatingOffer ||
        repository is! RemoteAssistanceRepository ||
        incidentId == null) {
      return;
    }
    _updatingOffer = true;
    notifyListeners();
    try {
      await repository.setStatus(id, status);
      await _loadOffers(incidentId);
    } catch (_) {
      _offersUnavailable = true;
    } finally {
      _updatingOffer = false;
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

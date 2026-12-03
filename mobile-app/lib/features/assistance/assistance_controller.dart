import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../../data/repositories/assistance_repository.dart';
import '../../data/remote/remote_assistance_repository.dart';
import '../../models/assistance_offer.dart';
import '../../models/sync_state.dart';

class AssistanceController extends ChangeNotifier {
  final AssistanceRepository _assistanceRepo;
  final _uuid = const Uuid();

  List<AssistanceOffer> _myOffers = [];
  bool _isLoading = false;
  bool _isSubmitting = false;
  String? _errorMessage;
  String? _successMessage;
  AssistanceOffer? _unconfirmedOffer;

  AssistanceController({required AssistanceRepository assistanceRepository})
    : _assistanceRepo = assistanceRepository {
    loadMyOffers();
  }

  List<AssistanceOffer> get myOffers => _myOffers;
  bool get isLoading => _isLoading;
  bool get isSubmitting => _isSubmitting;
  String? get errorMessage => _errorMessage;
  String? get successMessage => _successMessage;

  Future<void> loadMyOffers() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _myOffers = await _assistanceRepo.getMyOffers();
    } catch (e) {
      _errorMessage = 'Failed to load assistance offers.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> submitOffer({
    required String incidentId,
    required OfferType offerType,
    required String message,
    String? nearbyNotificationId,
  }) async {
    _isSubmitting = true;
    _errorMessage = null;
    _successMessage = null;
    notifyListeners();

    try {
      final prior = _unconfirmedOffer;
      final offer =
          prior != null &&
              prior.incidentId == incidentId &&
              prior.offerType == offerType &&
              prior.nearbyNotificationId == nearbyNotificationId &&
              prior.message == message.trim()
          ? prior
          : AssistanceOffer(
              clientActionId: _uuid.v4(),
              incidentId: incidentId,
              offerType: offerType,
              message: message.trim(),
              createdAt: DateTime.now(),
              syncState: SyncState.localOnly,
              nearbyNotificationId: nearbyNotificationId,
            );

      _unconfirmedOffer = offer;
      final receipt = await _assistanceRepo.submitOffer(offer);
      if (receipt.syncState != SyncState.serverAcknowledged) {
        _errorMessage = 'Assistance receipt is still unconfirmed.';
        return false;
      }
      _unconfirmedOffer = null;
      _successMessage = 'Assistance offer received.';
      await loadMyOffers();
      return true;
    } catch (e) {
      _errorMessage =
          'Assistance receipt could not be confirmed. Retry this offer while the form is open.';
      return false;
    } finally {
      _isSubmitting = false;
      notifyListeners();
    }
  }

  Future<void> updateStatus(String id, String status) async {
    final remote = _assistanceRepo;
    if (_isSubmitting || remote is! RemoteAssistanceRepository) return;
    _isSubmitting = true;
    _errorMessage = null;
    _successMessage = null;
    notifyListeners();
    try {
      await remote.setStatus(id, status);
      await loadMyOffers();
    } catch (_) {
      _errorMessage = 'The assistance update could not be confirmed.';
    } finally {
      _isSubmitting = false;
      notifyListeners();
    }
  }
}

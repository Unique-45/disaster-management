import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../../data/repositories/assistance_repository.dart';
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
  }) async {
    _isSubmitting = true;
    _errorMessage = null;
    _successMessage = null;
    notifyListeners();

    try {
      final offer = AssistanceOffer(
        clientActionId: _uuid.v4(),
        incidentId: incidentId,
        offerType: offerType,
        message: message.trim(),
        createdAt: DateTime.now(),
        syncState: SyncState.localOnly,
      );

      await _assistanceRepo.submitOffer(offer);
      _successMessage =
          'Assistance offer recorded. Thank you for supporting your community safely.';
      await loadMyOffers();
      return true;
    } catch (e) {
      _errorMessage = 'Could not submit offer. Saved locally on phone.';
      return false;
    } finally {
      _isSubmitting = false;
      notifyListeners();
    }
  }
}

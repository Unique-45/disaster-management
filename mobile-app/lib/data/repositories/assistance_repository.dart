import '../../models/assistance_offer.dart';
import '../../models/sync_state.dart';

abstract class AssistanceRepository {
  Future<AssistanceOffer> submitOffer(AssistanceOffer offer);
  Future<List<AssistanceOffer>> getOffersForIncident(String incidentId);
  Future<List<AssistanceOffer>> getMyOffers();
}

class MockAssistanceRepository implements AssistanceRepository {
  final List<AssistanceOffer> _offers = [];

  @override
  Future<AssistanceOffer> submitOffer(AssistanceOffer offer) async {
    await Future.delayed(const Duration(milliseconds: 200));
    final saved = AssistanceOffer(
      clientActionId: offer.clientActionId,
      incidentId: offer.incidentId,
      offerType: offer.offerType,
      message: offer.message,
      createdAt: offer.createdAt,
      syncState: SyncState.serverAcknowledged,
    );
    _offers.add(saved);
    return saved;
  }

  @override
  Future<List<AssistanceOffer>> getOffersForIncident(String incidentId) async {
    return _offers.where((o) => o.incidentId == incidentId).toList();
  }

  @override
  Future<List<AssistanceOffer>> getMyOffers() async {
    return List.unmodifiable(_offers);
  }
}

import '../../core/constants/api_paths.dart';
import '../../models/assistance_offer.dart';
import '../../models/sync_state.dart';
import '../repositories/assistance_repository.dart';
import 'api_client.dart';

class RemoteAssistanceRepository implements AssistanceRepository {
  final ApiClient _apiClient;
  final List<AssistanceOffer> _localOffers = [];

  RemoteAssistanceRepository({required ApiClient apiClient})
      : _apiClient = apiClient;

  static String _mapOfferTypeToBackend(OfferType type) {
    return switch (type) {
      OfferType.supplies => 'FOOD_WATER',
      OfferType.shelter => 'SHELTER',
      OfferType.firstAid => 'FIRST_AID',
      OfferType.transportation => 'TRANSPORT',
      OfferType.other => 'OTHER',
    };
  }

  static OfferType _mapOfferTypeFromBackend(String? type) {
    if (type == null) return OfferType.other;
    return switch (type.toUpperCase()) {
      'FOOD_WATER' || 'SUPPLIES' => OfferType.supplies,
      'SHELTER' => OfferType.shelter,
      'FIRST_AID' => OfferType.firstAid,
      'TRANSPORT' || 'TRANSPORTATION' => OfferType.transportation,
      _ => OfferType.other,
    };
  }

  @override
  Future<AssistanceOffer> submitOffer(AssistanceOffer offer) async {
    final payload = {
      'incidentId': offer.incidentId,
      'clientActionId': offer.clientActionId,
      'offerType': _mapOfferTypeToBackend(offer.offerType),
      'message': offer.message.isNotEmpty ? offer.message : 'Offering assistance',
      'createdAt': offer.createdAt.toUtc().toIso8601String(),
    };

    try {
      await _apiClient.post(
        ApiPaths.assistanceOffers(offer.incidentId),
        body: payload,
      );

      final saved = AssistanceOffer(
        clientActionId: offer.clientActionId,
        incidentId: offer.incidentId,
        offerType: offer.offerType,
        message: offer.message,
        createdAt: offer.createdAt,
        syncState: SyncState.serverAcknowledged,
      );
      _localOffers.add(saved);
      return saved;
    } catch (_) {
      // Local fallback
      final saved = AssistanceOffer(
        clientActionId: offer.clientActionId,
        incidentId: offer.incidentId,
        offerType: offer.offerType,
        message: offer.message,
        createdAt: offer.createdAt,
        syncState: SyncState.pending,
      );
      _localOffers.add(saved);
      return saved;
    }
  }

  @override
  Future<List<AssistanceOffer>> getOffersForIncident(String incidentId) async {
    try {
      final response = await _apiClient.get(
        ApiPaths.assistanceOffers(incidentId),
      );
      final data = response['data'] as Map<String, dynamic>?;
      final items = (data?['items'] as List<dynamic>?) ?? [];

      final List<AssistanceOffer> result = [];
      for (final raw in items) {
        if (raw is Map<String, dynamic>) {
          result.add(
            AssistanceOffer(
              clientActionId: (raw['clientActionId'] ?? raw['id'] ?? '').toString(),
              incidentId: (raw['incidentId'] ?? incidentId).toString(),
              offerType: _mapOfferTypeFromBackend(raw['offerType']?.toString()),
              message: raw['message']?.toString() ?? '',
              createdAt: DateTime.tryParse(raw['createdAt']?.toString() ?? '') ?? DateTime.now(),
              syncState: SyncState.serverAcknowledged,
            ),
          );
        }
      }

      return result.isNotEmpty
          ? result
          : _localOffers.where((o) => o.incidentId == incidentId).toList();
    } catch (_) {
      return _localOffers.where((o) => o.incidentId == incidentId).toList();
    }
  }

  @override
  Future<List<AssistanceOffer>> getMyOffers() async {
    return List.unmodifiable(_localOffers);
  }
}

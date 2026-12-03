import '../../core/errors/app_exception.dart';
import '../../models/assistance_offer.dart';
import '../../models/sync_state.dart';
import '../repositories/assistance_repository.dart';
import 'api_client.dart';

class RemoteAssistanceRepository implements AssistanceRepository {
  RemoteAssistanceRepository({required ApiClient apiClient})
    : _apiClient = apiClient;

  final ApiClient _apiClient;
  static const _offers = '/api/v1/assistance-offers';
  static const _states = {
    'OFFERED',
    'ACCEPTED',
    'DECLINED',
    'CANCELLED',
    'IN_PROGRESS',
    'COMPLETED',
    'EXPIRED',
  };

  static AssistanceOffer _fromServer(Object? value) {
    if (value is Map<String, dynamic>) {
      final createdAt = DateTime.tryParse(value['createdAt']?.toString() ?? '');
      final status = value['status'];
      final id = value['id'];
      final incident = value['incidentId'];
      final type = value['assistanceType'];
      if (id is String &&
          id.isNotEmpty &&
          incident is String &&
          incident.isNotEmpty &&
          createdAt != null &&
          status is String &&
          _states.contains(status) &&
          type is String &&
          type.isNotEmpty) {
        return AssistanceOffer(
          clientActionId: id,
          incidentId: incident,
          offerType: OfferType.fromString(type),
          message: value['message']?.toString() ?? '',
          createdAt: createdAt,
          syncState: SyncState.serverAcknowledged,
          workflowStatus: status,
          canReview: value['canReview'] == true,
        );
      }
    }
    throw const NetworkException(
      'The server response did not confirm the assistance offer.',
    );
  }

  @override
  Future<AssistanceOffer> submitOffer(AssistanceOffer offer) async {
    if (offer.offerType != OfferType.supplies) {
      throw const ValidationException(
        'Only offers of food, water and supplies are available.',
      );
    }
    final receipt = await _apiClient.postWithMetadata(
      _offers,
      body: {
        'id': offer.clientActionId,
        if (offer.nearbyNotificationId case final notification?)
          'nearbyNotificationId': notification
        else
          'incidentId': offer.incidentId,
        'assistanceType': 'FOOD_WATER',
        if (offer.message.isNotEmpty) 'message': offer.message,
      },
    );
    if (!receipt.isSuccessful) {
      throw ServerException(
        'Assistance submission was not confirmed.',
        statusCode: receipt.statusCode,
        code: receipt.errorCode,
      );
    }
    final data = receipt.body?['data'];
    if (receipt.requestId == null ||
        receipt.body?['success'] != true ||
        data is! Map<String, dynamic> ||
        data['committed'] != true ||
        !((receipt.statusCode == 201 && data['duplicate'] == false) ||
            (receipt.statusCode == 200 && data['duplicate'] == true)) ||
        data['id'] != offer.clientActionId ||
        (offer.nearbyNotificationId == null
            ? data['incidentId'] != offer.incidentId
            : data['nearbyNotificationId'] != offer.nearbyNotificationId) ||
        data['assistanceType'] != 'FOOD_WATER') {
      throw const NetworkException(
        'The server response did not confirm the assistance offer.',
      );
    }
    return _fromServer(data);
  }

  Future<List<AssistanceOffer>> _list(Map<String, String> filter) async {
    final response = await _apiClient.get(_offers, queryParams: filter);
    final data = response['data'];
    if (response['success'] != true || data is! Map || data['items'] is! List) {
      throw const NetworkException('Assistance history is unavailable.');
    }
    return (data['items'] as List).map(_fromServer).toList(growable: false);
  }

  @override
  Future<List<AssistanceOffer>> getOffersForIncident(String incidentId) =>
      _list({'incidentId': incidentId, 'limit': '50'});

  @override
  Future<List<AssistanceOffer>> getMyOffers() =>
      _list({'mine': 'true', 'limit': '50'});

  Future<void> setStatus(String id, String status) async {
    final response = await _apiClient.patch(
      '$_offers/$id/status',
      body: {'status': status},
    );
    final data = response['data'];
    if (response['success'] != true ||
        data is! Map ||
        data['id'] != id ||
        data['status'] != status) {
      throw const NetworkException(
        'The server response did not confirm the assistance update.',
      );
    }
  }
}

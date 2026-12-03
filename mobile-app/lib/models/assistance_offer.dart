import '../core/utils/date_time_utils.dart';
import 'sync_state.dart';

enum OfferType {
  supplies,
  shelter,
  firstAid,
  transportation,
  other;

  String get label => switch (this) {
    OfferType.supplies => 'Supplies / Food / Water',
    OfferType.shelter => 'Shelter',
    OfferType.firstAid => 'First Aid',
    OfferType.transportation => 'Transportation',
    OfferType.other => 'Other Assistance',
  };

  static OfferType fromString(String? value) {
    if (value == null) return OfferType.other;
    return switch (value.toUpperCase()) {
      'SUPPLIES' || 'FOOD_WATER' => OfferType.supplies,
      'SHELTER' => OfferType.shelter,
      'FIRST_AID' => OfferType.firstAid,
      'TRANSPORTATION' || 'TRANSPORT' => OfferType.transportation,
      _ => OfferType.other,
    };
  }

  String toApiString() => switch (this) {
    OfferType.supplies => 'SUPPLIES',
    OfferType.shelter => 'SHELTER',
    OfferType.firstAid => 'FIRST_AID',
    OfferType.transportation => 'TRANSPORTATION',
    OfferType.other => 'OTHER',
  };
}

class AssistanceOffer {
  final String clientActionId;
  final String incidentId;
  final OfferType offerType;
  final String message;
  final DateTime createdAt;
  final SyncState syncState;
  final String? workflowStatus;
  final bool canReview;
  final String? nearbyNotificationId;

  String? get workflowLabel => switch (workflowStatus) {
    'OFFERED' => 'Offered',
    'ACCEPTED' => 'Accepted',
    'IN_PROGRESS' => 'In progress',
    'COMPLETED' => 'Completion submitted',
    'DECLINED' => 'Declined',
    'CANCELLED' => 'Withdrawn',
    'EXPIRED' => 'Expired',
    _ => null,
  };

  const AssistanceOffer({
    required this.clientActionId,
    required this.incidentId,
    required this.offerType,
    required this.message,
    required this.createdAt,
    this.syncState = SyncState.localOnly,
    this.workflowStatus,
    this.canReview = false,
    this.nearbyNotificationId,
  });

  Map<String, dynamic> toApiJson() {
    return {
      'client_action_id': clientActionId,
      'offer_type': offerType.toApiString(),
      'message': message,
      'created_at': DateTimeUtils.toIso8601Utc(createdAt),
    };
  }

  factory AssistanceOffer.fromJson(
    Map<String, dynamic> json,
    String incidentId,
  ) {
    return AssistanceOffer(
      clientActionId: json['client_action_id'] as String,
      incidentId: incidentId,
      offerType: OfferType.fromString(json['offer_type'] as String?),
      message: json['message'] as String? ?? '',
      createdAt:
          DateTimeUtils.tryParse(json['created_at'] as String?) ??
          DateTime.now(),
      syncState: SyncState.fromString(json['sync_state'] as String?),
    );
  }
}

import '../core/utils/date_time_utils.dart';
import 'location_snapshot.dart';
import 'sync_state.dart';

enum EmergencyType {
  flood,
  fire,
  earthquake,
  buildingCollapse,
  roadBlockage,
  severeWeather,
  other;

  String get label => switch (this) {
    EmergencyType.flood => 'Flood',
    EmergencyType.fire => 'Fire',
    EmergencyType.earthquake => 'Earthquake',
    EmergencyType.buildingCollapse => 'Building Collapse',
    EmergencyType.roadBlockage => 'Road Blockage',
    EmergencyType.severeWeather => 'Storm / Cyclone',
    EmergencyType.other => 'Other Emergency',
  };

  static EmergencyType fromString(String? value) {
    if (value == null) return EmergencyType.other;
    return switch (value.toUpperCase()) {
      'FLOOD' => EmergencyType.flood,
      'FIRE' => EmergencyType.fire,
      'EARTHQUAKE' => EmergencyType.earthquake,
      'BUILDING_COLLAPSE' => EmergencyType.buildingCollapse,
      'ROAD_BLOCKAGE' => EmergencyType.roadBlockage,
      'SEVERE_WEATHER' || 'STORM' || 'CYCLONE' => EmergencyType.severeWeather,
      _ => EmergencyType.other,
    };
  }

  String toApiString() => switch (this) {
    EmergencyType.flood => 'FLOOD',
    EmergencyType.fire => 'FIRE',
    EmergencyType.earthquake => 'EARTHQUAKE',
    EmergencyType.buildingCollapse => 'BUILDING_COLLAPSE',
    EmergencyType.roadBlockage => 'ROAD_BLOCKAGE',
    EmergencyType.severeWeather => 'SEVERE_WEATHER',
    EmergencyType.other => 'OTHER',
  };
}

enum Severity {
  low,
  moderate,
  high,
  critical,
  unknown;

  String get label => switch (this) {
    Severity.low => 'Low',
    Severity.moderate => 'Moderate',
    Severity.high => 'High',
    Severity.critical => 'Critical',
    Severity.unknown => 'Unknown',
  };

  static Severity fromString(String? value) {
    if (value == null) return Severity.unknown;
    return switch (value.toUpperCase()) {
      'LOW' => Severity.low,
      'MODERATE' => Severity.moderate,
      'HIGH' => Severity.high,
      'CRITICAL' => Severity.critical,
      _ => Severity.unknown,
    };
  }

  String toApiString() => switch (this) {
    Severity.low => 'LOW',
    Severity.moderate => 'MODERATE',
    Severity.high => 'HIGH',
    Severity.critical => 'CRITICAL',
    Severity.unknown => 'UNKNOWN',
  };
}

enum VerificationStatus {
  unverified,
  underReview,
  verified,
  disputed,
  rejected,
  unknown;

  String get label => switch (this) {
    VerificationStatus.unverified => 'Unverified',
    VerificationStatus.underReview => 'Under Review',
    VerificationStatus.verified => 'Verified by Authorities',
    VerificationStatus.disputed => 'Disputed',
    VerificationStatus.rejected => 'Rejected',
    VerificationStatus.unknown => 'Status Unknown',
  };

  static VerificationStatus fromString(String? value) {
    if (value == null) return VerificationStatus.unverified;
    return switch (value.toUpperCase()) {
      'UNVERIFIED' => VerificationStatus.unverified,
      'UNDER_REVIEW' => VerificationStatus.underReview,
      'VERIFIED' => VerificationStatus.verified,
      'DISPUTED' => VerificationStatus.disputed,
      'REJECTED' => VerificationStatus.rejected,
      _ => VerificationStatus.unknown,
    };
  }

  String toApiString() => switch (this) {
    VerificationStatus.unverified => 'UNVERIFIED',
    VerificationStatus.underReview => 'UNDER_REVIEW',
    VerificationStatus.verified => 'VERIFIED',
    VerificationStatus.disputed => 'DISPUTED',
    VerificationStatus.rejected => 'REJECTED',
    VerificationStatus.unknown => 'UNKNOWN',
  };
}

enum IncidentStatus {
  reported,
  underVerification,
  verified,
  assigned,
  rejected,
  duplicate,
  helpRequested,
  helpOffered,
  helpInProgress,
  resolutionReported,
  resolutionConfirmed,
  cancelled,
  expired,
  unknown;

  String get label => switch (this) {
    IncidentStatus.reported => 'Reported',
    IncidentStatus.underVerification => 'Under Review',
    IncidentStatus.verified => 'Verified',
    IncidentStatus.assigned => 'Team Assigned',
    IncidentStatus.rejected => 'Rejected',
    IncidentStatus.duplicate => 'Duplicate',
    IncidentStatus.helpRequested => 'Help Requested',
    IncidentStatus.helpOffered => 'Help Offered',
    IncidentStatus.helpInProgress => 'Rescue in Progress',
    IncidentStatus.resolutionReported => 'Resolution Reported',
    IncidentStatus.resolutionConfirmed => 'Resolution Confirmed',
    IncidentStatus.cancelled => 'Cancelled',
    IncidentStatus.expired => 'Expired',
    IncidentStatus.unknown => 'Unknown',
  };

  static IncidentStatus fromString(String? value) {
    if (value == null) return IncidentStatus.reported;
    return switch (value.toUpperCase()) {
      'REPORTED' || 'RECEIVED' => IncidentStatus.reported,
      'UNDER_VERIFICATION' ||
      'UNDER_REVIEW' => IncidentStatus.underVerification,
      'VERIFIED' => IncidentStatus.verified,
      'ASSIGNED' => IncidentStatus.assigned,
      'REJECTED' => IncidentStatus.rejected,
      'DUPLICATE' => IncidentStatus.duplicate,
      'HELP_REQUESTED' => IncidentStatus.helpRequested,
      'HELP_OFFERED' => IncidentStatus.helpOffered,
      'HELP_IN_PROGRESS' || 'IN_PROGRESS' => IncidentStatus.helpInProgress,
      'RESOLUTION_REPORTED' => IncidentStatus.resolutionReported,
      'RESOLUTION_CONFIRMED' ||
      'RESOLVED' => IncidentStatus.resolutionConfirmed,
      'CANCELLED' => IncidentStatus.cancelled,
      'EXPIRED' => IncidentStatus.expired,
      _ => IncidentStatus.unknown,
    };
  }

  String toApiString() => switch (this) {
    IncidentStatus.reported => 'REPORTED',
    IncidentStatus.underVerification => 'UNDER_VERIFICATION',
    IncidentStatus.verified => 'VERIFIED',
    IncidentStatus.assigned => 'ASSIGNED',
    IncidentStatus.rejected => 'REJECTED',
    IncidentStatus.duplicate => 'DUPLICATE',
    IncidentStatus.helpRequested => 'HELP_REQUESTED',
    IncidentStatus.helpOffered => 'HELP_OFFERED',
    IncidentStatus.helpInProgress => 'HELP_IN_PROGRESS',
    IncidentStatus.resolutionReported => 'RESOLUTION_REPORTED',
    IncidentStatus.resolutionConfirmed => 'RESOLUTION_CONFIRMED',
    IncidentStatus.cancelled => 'CANCELLED',
    IncidentStatus.expired => 'EXPIRED',
    IncidentStatus.unknown => 'UNKNOWN',
  };
}

class EmergencyPhoto {
  const EmergencyPhoto({
    this.base64,
    this.received = false,
    this.rejected = false,
    this.attempts = 0,
    this.retryAt,
  });

  final String? base64;
  final bool received;
  final bool rejected;
  final int attempts;
  final DateTime? retryAt;

  bool get canRetry => base64 != null && !received && !rejected;

  String get label {
    if (received) return 'Photo received by server';
    if (rejected) {
      return 'The server rejected the photo. Report status is separate.';
    }
    return 'Photo receipt pending. Report status is separate.';
  }

  Map<String, dynamic> toJson() => {
    'base64': base64,
    'received': received,
    'rejected': rejected,
    'attempts': attempts,
    'retryAt': retryAt?.toUtc().toIso8601String(),
  };

  factory EmergencyPhoto.fromJson(Map<String, dynamic> json) => EmergencyPhoto(
    base64: json['base64'] as String?,
    received: json['received'] == true,
    rejected: json['rejected'] == true,
    attempts: json['attempts'] as int? ?? 0,
    retryAt: DateTime.tryParse(json['retryAt'] as String? ?? ''),
  );
}

class EmergencyReport {
  final String clientReportId;
  final bool isQuickSos;
  final String? incidentId; // Server assigned ID after acknowledgement
  final EmergencyType type;
  final Severity severity;
  final String description;
  final LocationSnapshot? location;
  final String? photoLocalPath;
  final String? photoUploadId;
  final EmergencyPhoto? photo;
  final DateTime createdAt;
  final DateTime updatedAt;
  final SyncState syncState;
  final VerificationStatus verificationStatus;
  final IncidentStatus incidentStatus;
  final String? serverReceivedAt;
  final int attempts;
  final DateTime? retryAt;
  final String? lastErrorCode;

  const EmergencyReport({
    required this.clientReportId,
    this.isQuickSos = false,
    this.incidentId,
    required this.type,
    required this.severity,
    required this.description,
    this.location,
    this.photoLocalPath,
    this.photoUploadId,
    this.photo,
    required this.createdAt,
    required this.updatedAt,
    this.syncState = SyncState.localOnly,
    this.verificationStatus = VerificationStatus.unverified,
    this.incidentStatus = IncidentStatus.reported,
    this.serverReceivedAt,
    this.attempts = 0,
    this.retryAt,
    this.lastErrorCode,
  });

  EmergencyReport copyWith({
    String? clientReportId,
    String? incidentId,
    EmergencyType? type,
    Severity? severity,
    String? description,
    LocationSnapshot? location,
    String? photoLocalPath,
    String? photoUploadId,
    EmergencyPhoto? photo,
    DateTime? createdAt,
    DateTime? updatedAt,
    SyncState? syncState,
    VerificationStatus? verificationStatus,
    IncidentStatus? incidentStatus,
    String? serverReceivedAt,
    int? attempts,
    DateTime? retryAt,
    String? lastErrorCode,
  }) {
    return EmergencyReport(
      clientReportId: clientReportId ?? this.clientReportId,
      isQuickSos: isQuickSos,
      incidentId: incidentId ?? this.incidentId,
      type: type ?? this.type,
      severity: severity ?? this.severity,
      description: description ?? this.description,
      location: location ?? this.location,
      photoLocalPath: photoLocalPath ?? this.photoLocalPath,
      photoUploadId: photoUploadId ?? this.photoUploadId,
      photo: photo ?? this.photo,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      syncState: syncState ?? this.syncState,
      verificationStatus: verificationStatus ?? this.verificationStatus,
      incidentStatus: incidentStatus ?? this.incidentStatus,
      serverReceivedAt: serverReceivedAt ?? this.serverReceivedAt,
      attempts: attempts ?? this.attempts,
      retryAt: retryAt ?? this.retryAt,
      lastErrorCode: syncState == SyncState.serverAcknowledged
          ? null
          : lastErrorCode ?? this.lastErrorCode,
    );
  }

  /// Full JSON representation for local persistence
  Map<String, dynamic> toJson() {
    return {
      'client_report_id': clientReportId,
      if (isQuickSos) 'is_quick_sos': true,
      'incident_id': incidentId,
      'type': type.toApiString(),
      'severity': severity.toApiString(),
      'description': description,
      'location': location?.toJson(),
      'photo_local_path': photoLocalPath,
      'photo_upload_id': photoUploadId,
      if (photo != null) 'photo': photo!.toJson(),
      'created_at': DateTimeUtils.toIso8601Utc(createdAt),
      'updated_at': DateTimeUtils.toIso8601Utc(updatedAt),
      'sync_state': syncState.toApiString(),
      'verification_status': verificationStatus.toApiString(),
      'incident_status': incidentStatus.toApiString(),
      'server_received_at': serverReceivedAt,
      'attempts': attempts,
      'retry_at': retryAt?.toUtc().toIso8601String(),
      'last_error_code': lastErrorCode,
    };
  }

  /// JSON payload format for POST /api/emergencies per README §6.1
  Map<String, dynamic> toApiJson() {
    return {
      'client_report_id': clientReportId,
      'type': type.toApiString(),
      'severity': severity.toApiString(),
      'description': description,
      'location': location?.toJson(),
      'photo_upload_id': photoUploadId,
      'created_at': DateTimeUtils.toIso8601Utc(createdAt),
      'source_channel': 'MOBILE_APP',
    };
  }

  factory EmergencyReport.fromJson(Map<String, dynamic> json) {
    return EmergencyReport(
      clientReportId: json['client_report_id'] as String,
      isQuickSos: json['is_quick_sos'] == true,
      incidentId: json['incident_id'] as String?,
      type: EmergencyType.fromString(json['type'] as String?),
      severity: Severity.fromString(json['severity'] as String?),
      description: json['description'] as String? ?? '',
      location: json['location'] != null
          ? LocationSnapshot.fromJson(json['location'] as Map<String, dynamic>)
          : null,
      photoLocalPath: json['photo_local_path'] as String?,
      photoUploadId: json['photo_upload_id'] as String?,
      photo: json['photo'] is Map<String, dynamic>
          ? EmergencyPhoto.fromJson(json['photo'] as Map<String, dynamic>)
          : null,
      createdAt:
          DateTimeUtils.tryParse(json['created_at'] as String?) ??
          DateTime.now(),
      updatedAt:
          DateTimeUtils.tryParse(json['updated_at'] as String?) ??
          DateTime.now(),
      syncState: SyncState.fromString(json['sync_state'] as String?),
      verificationStatus: VerificationStatus.fromString(
        json['verification_status'] as String?,
      ),
      incidentStatus: IncidentStatus.fromString(
        json['incident_status'] as String?,
      ),
      serverReceivedAt: json['server_received_at'] as String?,
      attempts: json['attempts'] as int? ?? 0,
      retryAt: DateTime.tryParse(json['retry_at'] as String? ?? ''),
      lastErrorCode: json['last_error_code'] as String?,
    );
  }
}

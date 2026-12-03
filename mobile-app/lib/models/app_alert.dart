import '../core/utils/date_time_utils.dart';
import '../core/utils/freshness_utils.dart';
import 'emergency.dart';
import 'sync_state.dart';

enum AlertSourceType {
  officialMeteorological,
  unverifiedExternal,
  demo,
  peerBluetooth,
  citizenReport;

  String get label => switch (this) {
    AlertSourceType.officialMeteorological => 'Official Weather / Authority',
    AlertSourceType.unverifiedExternal => 'External source · Unverified',
    AlertSourceType.demo => 'Simulated data',
    AlertSourceType.peerBluetooth => 'Nearby Device (Bluetooth)',
    AlertSourceType.citizenReport => 'Citizen Emergency Report',
  };

  bool get isOfficial => this == AlertSourceType.officialMeteorological;

  static AlertSourceType fromString(String? value) {
    if (value == null) return AlertSourceType.citizenReport;
    return switch (value.toUpperCase()) {
      'OFFICIAL_METEOROLOGICAL' ||
      'OFFICIAL' => AlertSourceType.officialMeteorological,
      'DEMO' => AlertSourceType.demo,
      'UNVERIFIED_EXTERNAL' => AlertSourceType.unverifiedExternal,
      'PEER_BLUETOOTH' || 'BLUETOOTH' => AlertSourceType.peerBluetooth,
      _ => AlertSourceType.citizenReport,
    };
  }
}

class AppAlert {
  final String alertId;
  final String title;
  final String message;
  final Severity severity;
  final AlertSourceType sourceType;
  final String? sourceName; // e.g. "India Meteorological Department (IMD)"
  final String? area;
  final DateTime? issuedAt;
  final DateTime? validUntil;
  final DateTime receivedAt;
  final FreshnessState freshness;
  final DateTime? validFrom;
  final bool cachedFeed;

  const AppAlert({
    required this.alertId,
    required this.title,
    required this.message,
    required this.severity,
    required this.sourceType,
    this.sourceName,
    this.area,
    this.issuedAt,
    this.validUntil,
    required this.receivedAt,
    this.freshness = FreshnessState.current,
    this.validFrom,
    this.cachedFeed = false,
  });

  bool get isExpired {
    if (validUntil == null) return false;
    return !DateTime.now().isBefore(validUntil!);
  }

  FreshnessState get evaluatedFreshness {
    if (isExpired) return FreshnessState.expired;
    if (validFrom?.isAfter(DateTime.now()) == true) {
      return FreshnessState.unknown;
    }
    if (freshness != FreshnessState.current) return freshness;
    return FreshnessUtils.calculateFreshness(
      timestamp: receivedAt,
      validUntil: validUntil,
    );
  }

  factory AppAlert.fromJson(Map<String, dynamic> json) {
    return AppAlert(
      alertId: json['alert_id'] as String,
      title: json['title'] as String? ?? 'Alert',
      message: json['message'] as String? ?? '',
      severity: Severity.fromString(json['severity'] as String?),
      sourceType: AlertSourceType.fromString(json['source_type'] as String?),
      sourceName: json['source_name'] as String?,
      area: json['area'] as String?,
      issuedAt: DateTimeUtils.tryParse(json['issued_at'] as String?),
      validUntil: DateTimeUtils.tryParse(json['valid_until'] as String?),
      receivedAt:
          DateTimeUtils.tryParse(json['received_at'] as String?) ??
          DateTime.now(),
      freshness: FreshnessState.fromString(json['freshness_state'] as String?),
    );
  }
}

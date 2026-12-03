import '../core/utils/date_time_utils.dart';

enum LocationSource {
  gps,
  manual,
  lastKnown;

  String get label => switch (this) {
    LocationSource.gps => 'GPS',
    LocationSource.manual => 'Manual',
    LocationSource.lastKnown => 'Last-known',
  };

  static LocationSource fromString(String? value) {
    if (value == null) return LocationSource.gps;
    return switch (value.toUpperCase()) {
      'GPS' => LocationSource.gps,
      'MANUAL' => LocationSource.manual,
      'LAST_KNOWN' => LocationSource.lastKnown,
      _ => LocationSource.gps,
    };
  }

  String toApiString() => switch (this) {
    LocationSource.gps => 'GPS',
    LocationSource.manual => 'MANUAL',
    LocationSource.lastKnown => 'LAST_KNOWN',
  };
}

class LocationSnapshot {
  final double latitude;
  final double longitude;
  final double? accuracyMeters;
  final DateTime capturedAt;
  final LocationSource source;
  final bool isCurrent;
  final bool captureTimeKnown;

  const LocationSnapshot({
    required this.latitude,
    required this.longitude,
    this.accuracyMeters,
    required this.capturedAt,
    this.source = LocationSource.gps,
    this.isCurrent = true,
    this.captureTimeKnown = true,
  });

  Map<String, dynamic> toJson() {
    return {
      'latitude': latitude,
      'longitude': longitude,
      'accuracy_meters': accuracyMeters,
      'captured_at': DateTimeUtils.toIso8601Utc(capturedAt),
      'source': source.toApiString(),
      if (!isCurrent) 'is_current': false,
      if (!captureTimeKnown) 'capture_time_known': false,
    };
  }

  factory LocationSnapshot.fromJson(Map<String, dynamic> json) {
    return LocationSnapshot(
      latitude: (json['latitude'] as num).toDouble(),
      longitude: (json['longitude'] as num).toDouble(),
      accuracyMeters: (json['accuracy_meters'] as num?)?.toDouble(),
      capturedAt:
          DateTimeUtils.tryParse(json['captured_at'] as String?) ??
          DateTime.now(),
      source: LocationSource.fromString(json['source'] as String?),
      captureTimeKnown: json['capture_time_known'] as bool? ??
          DateTimeUtils.tryParse(json['captured_at'] as String?) != null,
      isCurrent:
          json['is_current'] as bool? ??
          LocationSource.fromString(json['source'] as String?) !=
              LocationSource.lastKnown,
    );
  }

  String get ageDescription => captureTimeKnown
      ? DateTimeUtils.formatRelativeAge(capturedAt)
      : 'Time unavailable';

  @override
  String toString() {
    final acc = accuracyMeters != null
        ? ' (±${accuracyMeters!.toStringAsFixed(1)}m)'
        : '';
    final cur = isCurrent ? 'Current' : 'Last-known';
    return '$cur $source: ${latitude.toStringAsFixed(4)}, ${longitude.toStringAsFixed(4)}$acc [$ageDescription]';
  }
}

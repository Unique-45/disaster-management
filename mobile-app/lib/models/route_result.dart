import '../core/utils/date_time_utils.dart';
import 'sync_state.dart';

enum RouteStatus {
  routeFound,
  noRouteFound,
  staleData,
  serviceUnavailable,
  invalidRequest;

  String get label => switch (this) {
    RouteStatus.routeFound => 'Route Found',
    RouteStatus.noRouteFound => 'No Route Found',
    RouteStatus.staleData => 'Route Based on Stale Road Data',
    RouteStatus.serviceUnavailable => 'Routing Service Unavailable',
    RouteStatus.invalidRequest => 'Invalid Route Request',
  };

  static RouteStatus fromString(String? value) {
    if (value == null) return RouteStatus.serviceUnavailable;
    return switch (value.toUpperCase()) {
      'ROUTE_FOUND' => RouteStatus.routeFound,
      'NO_ROUTE_FOUND' => RouteStatus.noRouteFound,
      'STALE_DATA' => RouteStatus.staleData,
      'SERVICE_UNAVAILABLE' => RouteStatus.serviceUnavailable,
      _ => RouteStatus.invalidRequest,
    };
  }
}

class RoutePoint {
  final double latitude;
  final double longitude;

  const RoutePoint(this.latitude, this.longitude);

  factory RoutePoint.fromJson(List<dynamic> coords) {
    // Assuming [lat, lng] or GeoJSON [lng, lat]
    return RoutePoint(
      (coords[0] as num).toDouble(),
      (coords[1] as num).toDouble(),
    );
  }
}

class RouteResult {
  final String requestId;
  final RouteStatus status;
  final String algorithm;
  final DateTime generatedAt;
  final FreshnessState dataFreshness;
  final List<String> warnings;
  final int distanceMeters;
  final int estimatedDurationSeconds;
  final List<RoutePoint> geometry;
  final bool blockedEdgesExcluded;
  final DateTime? validUntil;

  const RouteResult({
    required this.requestId,
    required this.status,
    required this.algorithm,
    required this.generatedAt,
    required this.dataFreshness,
    this.warnings = const [],
    required this.distanceMeters,
    required this.estimatedDurationSeconds,
    this.geometry = const [],
    this.blockedEdgesExcluded = true,
    this.validUntil,
  });

  String get formattedDuration {
    final minutes = (estimatedDurationSeconds / 60).round();
    if (minutes < 60) return '$minutes mins';
    final hours = minutes ~/ 60;
    final remMins = minutes % 60;
    return '${hours}h ${remMins}m';
  }

  String get formattedDistance {
    if (distanceMeters < 1000) return '$distanceMeters m';
    final km = (distanceMeters / 1000).toStringAsFixed(1);
    return '$km km';
  }

  factory RouteResult.fromJson(Map<String, dynamic> json) {
    final rawGeometry = json['geometry'] as List<dynamic>? ?? [];
    return RouteResult(
      requestId: json['request_id'] as String? ?? '',
      status: RouteStatus.fromString(json['status'] as String?),
      algorithm: json['algorithm'] as String? ?? 'DYNAMIC_A_STAR',
      generatedAt:
          DateTimeUtils.tryParse(json['generated_at'] as String?) ??
          DateTime.now(),
      dataFreshness: FreshnessState.fromString(
        json['data_freshness'] as String?,
      ),
      warnings:
          (json['warnings'] as List<dynamic>?)
              ?.map((e) => e.toString())
              .toList() ??
          [],
      distanceMeters: (json['distance_meters'] as num?)?.toInt() ?? 0,
      estimatedDurationSeconds:
          (json['estimated_duration_seconds'] as num?)?.toInt() ?? 0,
      geometry: rawGeometry
          .whereType<List<dynamic>>()
          .map((pt) => RoutePoint.fromJson(pt))
          .toList(),
      blockedEdgesExcluded: json['blocked_edges_excluded'] as bool? ?? true,
    );
  }
}

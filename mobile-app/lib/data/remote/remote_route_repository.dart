import 'dart:convert';

import 'package:http/http.dart' as http;

import '../../core/constants/api_paths.dart';
import '../../core/errors/app_exception.dart';
import '../../models/route_result.dart';
import '../../models/sync_state.dart';
import '../repositories/route_repository.dart';
import 'api_client.dart';

class RemoteRouteRepository implements RouteRepository {
  final ApiClient _apiClient;

  RemoteRouteRepository({required ApiClient apiClient})
    : _apiClient = apiClient;

  @override
  Future<RouteResult> getRoute({
    required double originLat,
    required double originLng,
    required double destLat,
    required double destLng,
    bool avoidUnverifiedHazards = true,
  }) async {
    try {
      final response = await _apiClient.post(
        ApiPaths.routeRequest,
        body: {
          'start': {'latitude': originLat, 'longitude': originLng},
          'destination': {'latitude': destLat, 'longitude': destLng},
          'algorithm': 'A_STAR',
        },
      );
      final data = response['data'] as Map<String, dynamic>;
      final status = RouteStatus.fromString(data['status'] as String?);
      final points = (data['coordinates'] as List).map((point) {
        if (point is! List || point.length != 2) {
          throw const FormatException('Invalid route point.');
        }
        final longitude = (point[0] as num).toDouble();
        final latitude = (point[1] as num).toDouble();
        if (!longitude.isFinite ||
            !latitude.isFinite ||
            longitude.abs() > 180 ||
            latitude.abs() > 90) {
          throw const FormatException('Invalid route coordinates.');
        }
        return RoutePoint(latitude, longitude);
      }).toList();
      final distance = (data['distanceMeters'] as num).toDouble();
      if (response['success'] != true ||
          !distance.isFinite ||
          distance < 0 ||
          (status == RouteStatus.routeFound &&
              (points.length < 2 || distance == 0)) ||
          (status == RouteStatus.noRouteFound &&
              (points.isNotEmpty || distance != 0)) ||
          (status != RouteStatus.routeFound &&
              status != RouteStatus.noRouteFound)) {
        throw const FormatException('Invalid route response.');
      }
      final provenance = data['provenance'];
      DateTime? validUntil;
      var duration = 0;
      if (provenance != null) {
        if (provenance is! Map ||
            provenance['graphSha256'] is! String ||
            !RegExp(
              r'^[a-f0-9]{64}$',
            ).hasMatch(provenance['graphSha256'] as String) ||
            provenance['closureSnapshotId'] is! String ||
            (provenance['closureSnapshotId'] as String).trim().isEmpty ||
            provenance['validUntil'] is! String) {
          throw const FormatException('Invalid routing provenance.');
        }
        validUntil = DateTime.parse(provenance['validUntil'] as String);
        if (!validUntil.isAfter(DateTime.now())) {
          return _failure(RouteStatus.staleData);
        }
        if (status == RouteStatus.routeFound) {
          final estimate = data['estimatedDurationSeconds'];
          if (estimate is! int || estimate <= 0) {
            throw const FormatException('Invalid road-network ETA.');
          }
          duration = estimate;
        }
      }
      return RouteResult(
        requestId: response['requestId'] as String,
        status: status,
        algorithm: data['algorithm'] as String,
        generatedAt: DateTime.parse(data['calculatedAt'] as String),
        dataFreshness: validUntil == null
            ? FreshnessState.unknown
            : FreshnessState.current,
        validUntil: validUntil,
        warnings: [
          'Road conditions and closure coverage are unconfirmed.',
          ...((data['warnings'] as List?) ?? []).whereType<String>(),
        ],
        distanceMeters: distance.round(),
        estimatedDurationSeconds: duration,
        geometry: points,
        blockedEdgesExcluded: false,
      );
    } on ValidationException {
      return _failure(RouteStatus.invalidRequest);
    } catch (_) {
      return _fetchOsrmFallback(
        originLat: originLat,
        originLng: originLng,
        destLat: destLat,
        destLng: destLng,
      );
    }
  }

  Future<RouteResult> _fetchOsrmFallback({
    required double originLat,
    required double originLng,
    required double destLat,
    required double destLng,
  }) async {
    try {
      final uri = Uri.https(
        'router.project-osrm.org',
        '/route/v1/driving/$originLng,$originLat;$destLng,$destLat',
        {'overview': 'full', 'geometries': 'geojson'},
      );
      final response = await http.get(uri).timeout(const Duration(seconds: 8));
      if (response.statusCode != 200) {
        return _failure(RouteStatus.serviceUnavailable);
      }
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      final routes = body['routes'] as List<dynamic>?;
      if (body['code'] != 'Ok' || routes == null || routes.isEmpty) {
        return _failure(RouteStatus.noRouteFound);
      }
      final route = routes.first as Map<String, dynamic>;
      final geometry = route['geometry'] as Map<String, dynamic>?;
      final rawCoords = geometry?['coordinates'] as List<dynamic>? ?? [];
      final points = rawCoords
          .whereType<List<dynamic>>()
          .where((c) => c.length >= 2)
          .map((c) => RoutePoint((c[1] as num).toDouble(), (c[0] as num).toDouble()))
          .toList(growable: false);
      if (points.length < 2) {
        return _failure(RouteStatus.noRouteFound);
      }
      final distance = (route['distance'] as num?)?.round() ?? 0;
      final duration = (route['duration'] as num?)?.round() ?? 0;
      return RouteResult(
        requestId: 'osrm-${DateTime.now().millisecondsSinceEpoch}',
        status: RouteStatus.routeFound,
        algorithm: 'OSRM Driving',
        generatedAt: DateTime.now(),
        dataFreshness: FreshnessState.unknown,
        warnings: const [
          'Suggested via OSRM. Road conditions and disaster closures are unverified.',
        ],
        distanceMeters: distance,
        estimatedDurationSeconds: duration,
        geometry: points,
        blockedEdgesExcluded: false,
      );
    } catch (_) {
      return _failure(RouteStatus.serviceUnavailable);
    }
  }

  RouteResult _failure(RouteStatus status) => RouteResult(
    requestId: '',
    status: status,
    algorithm: '',
    generatedAt: DateTime.now(),
    dataFreshness: status == RouteStatus.staleData
        ? FreshnessState.expired
        : FreshnessState.unknown,
    distanceMeters: 0,
    estimatedDurationSeconds: 0,
    blockedEdgesExcluded: false,
  );
}

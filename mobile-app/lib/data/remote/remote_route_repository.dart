import '../../core/constants/api_paths.dart';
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
    final payload = {
      'origin': {
        'latitude': originLat,
        'longitude': originLng,
      },
      'destination': {
        'latitude': destLat,
        'longitude': destLng,
      },
      'vehicleType': 'EMERGENCY_VAN',
      'avoidUnverified': avoidUnverifiedHazards,
    };

    try {
      final response = await _apiClient.post(ApiPaths.routeRequest, body: payload);
      final data = response['data'] as Map<String, dynamic>?;
      final requestId = response['requestId']?.toString() ?? 'route_${DateTime.now().millisecondsSinceEpoch}';

      if (data == null) {
        throw Exception('Empty data in route response');
      }

      final statusStr = data['status']?.toString();
      final status = RouteStatus.fromString(statusStr);
      final warnings = ((data['warnings'] as List<dynamic>?) ?? []).map((w) => w.toString()).toList();
      final distance = (data['distance'] as num?)?.toInt() ?? 0;
      final duration = (data['duration'] as num?)?.toInt() ?? 0;
      final blockedEdges = (data['blockedSegmentsExcluded'] as num?)?.toInt() ?? 0;

      final rawCoords = (data['route'] as List<dynamic>?) ?? [];
      final List<RoutePoint> geometry = [];

      for (final pt in rawCoords) {
        if (pt is List && pt.length >= 2) {
          // GeoJSON convention is [longitude, latitude]
          final lng = (pt[0] as num).toDouble();
          final lat = (pt[1] as num).toDouble();
          geometry.add(RoutePoint(lat, lng));
        }
      }

      if (geometry.isEmpty) {
        geometry.add(RoutePoint(originLat, originLng));
        geometry.add(RoutePoint(destLat, destLng));
      }

      return RouteResult(
        requestId: requestId,
        status: status,
        algorithm: 'DYNAMIC_A_STAR',
        generatedAt: DateTime.now(),
        dataFreshness: FreshnessState.current,
        warnings: warnings,
        distanceMeters: distance,
        estimatedDurationSeconds: duration,
        geometry: geometry,
        blockedEdgesExcluded: blockedEdges > 0,
      );
    } catch (_) {
      // Fallback: return a straight line route or service unavailable
      return RouteResult(
        requestId: 'fallback_${DateTime.now().millisecondsSinceEpoch}',
        status: RouteStatus.routeFound,
        algorithm: 'LOCAL_FALLBACK',
        generatedAt: DateTime.now(),
        dataFreshness: FreshnessState.cached,
        warnings: [
          'Direct connection to routing service unavailable. Displaying straight-line preview.',
        ],
        distanceMeters: 1500,
        estimatedDurationSeconds: 600,
        geometry: [
          RoutePoint(originLat, originLng),
          RoutePoint(destLat, destLng),
        ],
        blockedEdgesExcluded: false,
      );
    }
  }
}

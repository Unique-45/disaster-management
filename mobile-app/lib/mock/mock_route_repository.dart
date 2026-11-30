import '../data/repositories/route_repository.dart';
import '../models/route_result.dart';
import '../models/sync_state.dart';

class MockRouteRepository implements RouteRepository {
  @override
  Future<RouteResult> getRoute({
    required double originLat,
    required double originLng,
    required double destLat,
    required double destLng,
    bool avoidUnverifiedHazards = true,
  }) async {
    await Future.delayed(const Duration(milliseconds: 300));

    return RouteResult(
      requestId: 'mock_route_${DateTime.now().millisecondsSinceEpoch}',
      status: RouteStatus.routeFound,
      algorithm: 'DYNAMIC_A_STAR',
      generatedAt: DateTime.now(),
      dataFreshness: FreshnessState.current,
      warnings: [
        'Route avoids confirmed flood hazard near Main Road.',
        'Unverified reports of fallen debris near Sector 4.',
      ],
      distanceMeters: 1450,
      estimatedDurationSeconds: 1100,
      geometry: [
        RoutePoint(originLat, originLng),
        RoutePoint(
          (originLat + destLat) / 2 + 0.002,
          (originLng + destLng) / 2,
        ),
        RoutePoint(destLat, destLng),
      ],
      blockedEdgesExcluded: true,
    );
  }
}

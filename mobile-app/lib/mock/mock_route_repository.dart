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
      status: RouteStatus.serviceUnavailable,
      algorithm: 'UNAVAILABLE',
      generatedAt: DateTime.now(),
      dataFreshness: FreshnessState.unknown,
      warnings: const ['Road-network routing is unavailable in simulation.'],
      distanceMeters: 0,
      estimatedDurationSeconds: 0,
      blockedEdgesExcluded: false,
    );
  }
}

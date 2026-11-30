import '../../models/route_result.dart';

abstract class RouteRepository {
  Future<RouteResult> getRoute({
    required double originLat,
    required double originLng,
    required double destLat,
    required double destLng,
    bool avoidUnverifiedHazards = true,
  });
}

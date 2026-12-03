import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart' hide MapController;
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:provider/provider.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../profile/widgets/profile_bottom_nav.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/freshness_badge.dart';
import '../../models/route_result.dart';
import '../../services/location_service.dart';
import 'map_controller.dart';
import '../weather/local_conditions.dart';
import '../weather/local_conditions_cards.dart';

class MapScreen extends StatelessWidget {
  const MapScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<MapController>();
    final conditions = context.watch<LocalConditions?>();

    return CitizenScaffold(
      bottomNavigationBar: const CitizenNavigation(
        current: CitizenDestination.map,
      ),
      appBar: CitizenAppBar(
        title: const Text('Hazard & Route Map'),
        actions: [
          IconButton(
            icon: controller.isRefreshingLocation
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.refresh),
            tooltip: 'Refresh GPS location & route',
            onPressed: controller.isRefreshingLocation
                ? null
                : controller.refreshLocation,
          ),
        ],
      ),
      body: Column(
        children: [
          if (controller.routesEnabled)
            _buildRouteSafetyWarningBanner(controller.currentRoute),
          _buildPermissionAlertBanner(context, controller),
          Expanded(
            child: ListView(
              padding: CitizenScaffold.pageInsets,
              children: [
                if (conditions != null)
                  _buildLiveMap(context, controller, conditions)
                else
                  _buildMapSummary(context, controller),
                const SizedBox(height: 10),
                if (controller.isLoading) const LinearProgressIndicator(),
                if (controller.errorMessage case final error?)
                  ListTile(
                    leading: const Icon(Icons.info_outline),
                    title: Text(error),
                    trailing: TextButton(
                      onPressed: controller.isLoading
                          ? null
                          : controller.loadMapData,
                      child: const Text('Retry'),
                    ),
                  ),
                if (!controller.routesEnabled)
                  const Card(
                    child: ListTile(
                      leading: Icon(Icons.alt_route_outlined),
                      title: Text('Report locations'),
                      subtitle: Text(
                        'Pins show locations from your own submissions. Authorized rescue teams receive routes through their assignments.',
                      ),
                    ),
                  )
                else if (controller.currentRoute != null)
                  _buildRouteCard(controller.currentRoute!)
                else if (controller.isLocationUnavailable)
                  _buildNoLocationRouteNotice(context, controller),
                if (conditions != null) const PublishedAlertsCard(),
                if (controller.routesEnabled) _buildLegendCard(controller),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildRouteSafetyWarningBanner(RouteResult? route) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      color: const Color(0xFFFFF3E0),
      child: const Row(
        children: [
          Icon(Icons.shield_outlined, color: Color(0xFFE65100), size: 18),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              'Road conditions may change rapidly. A suggested route is not guaranteed safe.',
              style: TextStyle(
                fontSize: 12,
                color: Color(0xFF5D4037),
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPermissionAlertBanner(
    BuildContext context,
    MapController controller,
  ) {
    if (controller.permissionStatus == LocationPermissionStatus.granted) {
      return const SizedBox.shrink();
    }

    final IconData icon;
    final String message;
    final String actionText;
    final VoidCallback onAction;

    switch (controller.permissionStatus) {
      case LocationPermissionStatus.servicesDisabled:
        icon = Icons.location_disabled;
        message = 'Device GPS / Location Services are turned off.';
        actionText = 'Enable GPS';
        onAction = controller.openLocationSettings;
        break;
      case LocationPermissionStatus.denied:
        icon = Icons.lock_outline;
        message = kIsWeb
            ? 'Allow location in your browser’s site settings to show your position.'
            : 'Location permission is required to detect your coordinates.';
        actionText = 'Grant Permission';
        onAction = controller.requestLocationPermission;
        break;
      case LocationPermissionStatus.permanentlyDenied:
        icon = Icons.settings;
        message = kIsWeb
            ? 'Location is blocked. Allow it in your browser’s site settings.'
            : 'Location permission permanently denied. Enable in Settings.';
        actionText = kIsWeb ? 'Retry' : 'App Settings';
        onAction = kIsWeb
            ? controller.refreshLocation
            : controller.openAppSettings;
        break;
      case LocationPermissionStatus.timeout:
        icon = Icons.timer_outlined;
        message =
            kIsWeb
            ? 'Browser location timed out. Try again when location is available.'
            : 'GPS request timed out. Try again when location is available.';
        actionText = 'Retry Fix';
        onAction = controller.refreshLocation;
        break;
      case LocationPermissionStatus.unavailable:
        icon = Icons.warning_amber_rounded;
        message = 'Device location hardware is unavailable.';
        actionText = 'Retry';
        onAction = controller.refreshLocation;
        break;
      case LocationPermissionStatus.granted:
        return const SizedBox.shrink();
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      color: const Color(0xFFFBE9E7),
      child: Row(
        children: [
          Icon(icon, color: const Color(0xFFD84315), size: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(
                fontSize: 12,
                color: Color(0xFFBF360C),
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
          TextButton(
            onPressed: onAction,
            style: TextButton.styleFrom(
              visualDensity: VisualDensity.compact,
              padding: const EdgeInsets.symmetric(horizontal: 8),
            ),
            child: Text(
              actionText,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.bold,
                color: Color(0xFFD84315),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLiveMap(
    BuildContext context,
    MapController controller,
    LocalConditions conditions,
  ) {
    final area = conditions.point;
    final location = controller.userLocation;
    final center = area != null
        ? LatLng(area.latitude.clamp(-85.0, 85.0), area.longitude)
        : location != null
        ? LatLng(location.latitude.clamp(-85.0, 85.0), location.longitude)
        : const LatLng(0, 0);
    final route = controller.currentRoute;
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          SizedBox(
            height: 320,
            child: FlutterMap(
              key: ValueKey(center),
              options: MapOptions(
                initialCenter: center,
                initialZoom: area == null && location == null ? 2 : 12,
                minZoom: 2,
                maxZoom: 18,
                interactionOptions: const InteractionOptions(
                  flags: InteractiveFlag.all,
                ),
                backgroundColor: const Color(0xFFE6EDF6),
              ),
              children: [
                TileLayer(
                  urlTemplate: const String.fromEnvironment(
                    'RESQ_MAP_TILE_URL',
                    defaultValue:
                        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  ),
                  userAgentPackageName: 'com.disastermanagement.mobile_app',
                  panBuffer: 0,
                ),
                if (route?.status == RouteStatus.routeFound &&
                    route!.geometry.length > 1)
                  PolylineLayer(
                    polylines: [
                      Polyline(
                        points: route.geometry
                            .map((p) => LatLng(p.latitude, p.longitude))
                            .toList(),
                        strokeWidth: 4,
                        color: Colors.blue,
                      ),
                    ],
                  ),
                MarkerLayer(
                  markers: [
                    if (location != null)
                      Marker(
                        point: LatLng(location.latitude, location.longitude),
                        child: Tooltip(
                          message: controller.hasCurrentGpsLocation
                              ? 'Device location'
                              : 'Last-known location',
                          child: Icon(
                            Icons.my_location,
                            color: controller.hasCurrentGpsLocation
                                ? Colors.blue[800]
                                : Colors.orange[900],
                          ),
                        ),
                      )
                    else if (area != null)
                      Marker(
                        point: center,
                        child: const Tooltip(
                          message: 'Selected weather area',
                          child: Icon(
                            Icons.place_outlined,
                            color: Colors.blueGrey,
                          ),
                        ),
                      ),
                    for (final report in controller.incidents)
                      if (report.location case final point?)
                        Marker(
                          point: LatLng(point.latitude, point.longitude),
                          child: IconButton(
                            icon: const Icon(
                              Icons.location_on,
                              color: Color(0xFFB3261E),
                            ),
                            tooltip: 'Open ${report.type.label} report',
                            onPressed: () => Navigator.pushNamed(
                              context,
                              '/incident_details',
                              arguments:
                                  report.incidentId ?? report.clientReportId,
                            ),
                          ),
                        ),
                  ],
                ),
                SimpleAttributionWidget(
                  source: const Text('OpenStreetMap contributors'),
                  onTap: () => launchUrl(
                    Uri.parse('https://www.openstreetmap.org/copyright'),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(10),
            child: location != null
                ? _buildLocationStatusPill(controller)
                : Text(
                    area == null
                        ? 'Location unavailable. Pan or zoom to explore.'
                        : conditions.areaLabel,
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildMapSummary(BuildContext context, MapController controller) {
    final hasCurrent = controller.hasCurrentGpsLocation;
    final hasLastKnown = controller.hasLastKnownLocation;
    final userLoc = controller.userLocation;

    return Container(
      height: 230,
      decoration: BoxDecoration(
        color: const Color(0xFFE8EAF6),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.border),
      ),
      child: Stack(
        children: [
          Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.location_on,
                  size: 40,
                  color: hasCurrent
                      ? const Color(0xFF1565C0)
                      : (hasLastKnown
                            ? Colors.deepOrange
                            : AppColors.textSecondary),
                ),
                const SizedBox(height: 6),
                Text(
                  userLoc != null
                      ? 'Map Centered: ${userLoc.latitude.toStringAsFixed(4)}, ${userLoc.longitude.toStringAsFixed(4)}'
                      : 'Map Centered on Hazard Zone',
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  hasCurrent
                      ? 'Centered on live device GPS coordinates'
                      : (hasLastKnown
                            ? 'Centered on last-known cached coordinates'
                            : 'Awaiting device GPS fix'),
                  style: TextStyle(
                    fontSize: 11,
                    color: hasCurrent
                        ? const Color(0xFF1565C0)
                        : (hasLastKnown
                              ? Colors.deepOrange
                              : AppColors.textMuted),
                    fontWeight: FontWeight.w500,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  '${controller.incidents.length} Hazards Mapped Nearby',
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    fontSize: 12,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 2),
                const Text(
                  'Simulated incident locations',
                  style: TextStyle(fontSize: 10, color: AppColors.textMuted),
                ),
              ],
            ),
          ),
          Positioned(
            left: 12,
            bottom: 12,
            right: 12,
            child: _buildLocationStatusPill(controller),
          ),
        ],
      ),
    );
  }

  Widget _buildLocationStatusPill(MapController controller) {
    if (controller.hasCurrentGpsLocation) {
      final loc = controller.userLocation!;
      final acc = loc.accuracyMeters != null
          ? ' (±${loc.accuracyMeters!.toStringAsFixed(1)}m)'
          : '';
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: const Color(0xFF1565C0).withValues(alpha: 0.3),
          ),
          boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 4)],
        ),
        child: Row(
          children: [
            const Icon(Icons.my_location, size: 15, color: Color(0xFF1565C0)),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                'Current GPS: ${loc.latitude.toStringAsFixed(4)}, ${loc.longitude.toStringAsFixed(4)}$acc',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: Color(0xFF0D47A1),
                ),
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
      );
    } else if (controller.hasLastKnownLocation) {
      final loc = controller.userLocation!;
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: Colors.deepOrange.withValues(alpha: 0.4)),
          boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 4)],
        ),
        child: Row(
          children: [
            const Icon(Icons.history, size: 15, color: Colors.deepOrange),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                'Last-known: ${loc.latitude.toStringAsFixed(4)}, ${loc.longitude.toStringAsFixed(4)} [${loc.ageDescription}]',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: Colors.deepOrange,
                ),
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
      );
    } else {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: AppColors.severityCritical.withValues(alpha: 0.3),
          ),
          boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 4)],
        ),
        child: const Row(
          children: [
            Icon(
              Icons.location_off,
              size: 15,
              color: AppColors.severityCritical,
            ),
            SizedBox(width: 6),
            Expanded(
              child: Text(
                'Location unavailable — live GPS required',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: AppColors.severityCritical,
                ),
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
      );
    }
  }

  Widget _buildNoLocationRouteNotice(
    BuildContext context,
    MapController controller,
  ) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Row(
              children: [
                Icon(
                  Icons.route_outlined,
                  color: AppColors.textMuted,
                  size: 20,
                ),
                SizedBox(width: 8),
                Text(
                  'Route Calculation Standby',
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                ),
              ],
            ),
            const SizedBox(height: 8),
            const Text(
              'Dynamic evacuation routes require current GPS coordinates. When location permission is granted and GPS hardware fix is acquired, the app can request a route from the configured routing service.',
              style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              icon: const Icon(Icons.my_location, size: 16),
              label: const Text('Acquire GPS Coordinates'),
              onPressed: controller.refreshLocation,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildRouteCard(RouteResult route) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Flexible(
                  child: Text(
                    route.status.label,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                FreshnessBadge(freshness: route.dataFreshness),
              ],
            ),
            const SizedBox(height: 8),
            if (route.status == RouteStatus.routeFound)
              Row(
                children: [
                  const Icon(
                    Icons.directions_walk,
                    size: 18,
                    color: AppColors.primary,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    route.estimatedDurationSeconds > 0
                        ? '${route.formattedDistance} · Estimated ${route.formattedDuration}'
                        : '${route.formattedDistance} · ETA unavailable',
                    style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      fontSize: 14,
                    ),
                  ),
                ],
              ),
            const SizedBox(height: 12),
            if (route.warnings.isNotEmpty) ...[
              const Text(
                'Route Hazard Warnings:',
                style: TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                  color: AppColors.severityModerate,
                ),
              ),
              const SizedBox(height: 4),
              ...route.warnings.map(
                (w) => Padding(
                  padding: const EdgeInsets.only(bottom: 2),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        '• ',
                        style: TextStyle(fontWeight: FontWeight.bold),
                      ),
                      Expanded(
                        child: Text(w, style: const TextStyle(fontSize: 12)),
                      ),
                    ],
                  ),
                ),
              ),
            ],
            const SizedBox(height: 8),
            if (route.status == RouteStatus.routeFound ||
                route.status == RouteStatus.noRouteFound)
              Text(
                'Generated: ${DateTimeUtils.formatRelativeAge(route.generatedAt)}',
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textMuted,
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildLegendCard(MapController controller) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Map Legend & Status Colors',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
            ),
            const SizedBox(height: 12),
            _buildLegendItem(
              AppColors.severityCritical,
              'Critical Hazard (Flooding / Structural)',
            ),
            _buildLegendItem(
              AppColors.severityModerate,
              'Moderate Hazard (Road Blockage)',
            ),
            if (controller.hasCurrentGpsLocation)
              _buildLegendItem(
                const Color(0xFF1565C0),
                'Current GPS Location (Live Fix)',
              ),
            if (controller.hasLastKnownLocation)
              _buildLegendItem(Colors.deepOrange, 'Last-known Location (Cached)'),
            _buildLegendItem(
              AppColors.textMuted,
              'Location Unavailable (No GPS Fix)',
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildLegendItem(Color color, String text) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        children: [
          Container(
            width: 14,
            height: 14,
            decoration: BoxDecoration(color: color, shape: BoxShape.circle),
          ),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: const TextStyle(fontSize: 12))),
        ],
      ),
    );
  }
}

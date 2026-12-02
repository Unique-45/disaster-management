import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/theme/app_colors.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/app_error_view.dart';
import '../../core/widgets/freshness_badge.dart';
import '../../core/widgets/loading_view.dart';
import '../../core/widgets/status_badge.dart';
import '../../models/emergency.dart';
import '../../models/route_result.dart';
import '../../services/location_service.dart';
import 'map_controller.dart';
import 'osm_map_view.dart';

class MapScreen extends StatelessWidget {
  const MapScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<MapController>();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Hazard & Route Map'),
        actions: [
          IconButton(
            icon: controller.isRefreshingLocation
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : const Icon(Icons.refresh),
            tooltip: 'Refresh GPS location & route',
            onPressed: controller.isRefreshingLocation
                ? null
                : controller.refreshLocation,
          ),
        ],
      ),
      body: controller.isLoading
          ? const LoadingView(message: 'Acquiring GPS fix and hazards...')
          : controller.errorMessage != null
          ? AppErrorView(
              message: controller.errorMessage!,
              onRetry: controller.loadMapData,
            )
          : Column(
              children: [
                _buildRouteSafetyWarningBanner(controller.currentRoute),
                _buildPermissionAlertBanner(context, controller),
                Expanded(
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      // 1. Map Canvas Simulation / Overlay Info
                      _buildMapVisualPlaceholder(context, controller),
                      const SizedBox(height: 16),

                      // 2. Active Route Card or GPS Notice
                      if (!controller.routesEnabled)
                        const Card(
                          child: Padding(
                            padding: EdgeInsets.all(16),
                            child: Text(
                              'Routing is unavailable in this demonstration.',
                            ),
                          ),
                        )
                      else if (controller.currentRoute != null)
                        _buildRouteCard(controller.currentRoute!)
                      else if (controller.isLocationUnavailable)
                        _buildNoLocationRouteNotice(context, controller),
                      const SizedBox(height: 16),

                      // 3. Map Legend per README §5.6
                      _buildLegendCard(),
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
        message = 'Location permission is required to detect your coordinates.';
        actionText = 'Grant Permission';
        onAction = controller.requestLocationPermission;
        break;
      case LocationPermissionStatus.permanentlyDenied:
        icon = Icons.settings;
        message = 'Location permission permanently denied. Enable in Settings.';
        actionText = 'App Settings';
        onAction = controller.openAppSettings;
        break;
      case LocationPermissionStatus.timeout:
        icon = Icons.timer_outlined;
        message =
            'GPS satellite request timed out. Retrying may establish fix.';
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

  Widget _buildMapVisualPlaceholder(
    BuildContext context,
    MapController controller,
  ) {
    final hasCurrent = controller.hasCurrentGpsLocation;
    final hasLastKnown = controller.hasLastKnownLocation;
    final userLoc = controller.userLocation;
    final mappedCount = controller.mappedHazardCount;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        OsmMapView(
          userLocation: userLoc,
          hasCurrentGps: hasCurrent,
          incidents: controller.incidents,
          route: controller.currentRoute,
          onIncidentTap: (incident) =>
              _showHazardDetailsSheet(context, controller, incident),
        ),
        const SizedBox(height: 10),
        _buildLocationStatusPill(controller),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: Text(
                userLoc != null
                    ? 'Map Centered: ${userLoc.latitude.toStringAsFixed(4)}, ${userLoc.longitude.toStringAsFixed(4)}'
                    : 'Map Centered on Hazard Zone',
                style: const TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                ),
              ),
            ),
            Text(
              mappedCount == 0
                  ? 'No reported hazards nearby'
                  : '$mappedCount Hazards Mapped Nearby',
              style: const TextStyle(
                fontWeight: FontWeight.w600,
                fontSize: 12,
                color: AppColors.textPrimary,
              ),
            ),
          ],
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
                : (hasLastKnown ? Colors.deepOrange : AppColors.textMuted),
            fontWeight: FontWeight.w500,
          ),
        ),
      ],
    );
  }

  void _showHazardDetailsSheet(
    BuildContext context,
    MapController controller,
    EmergencyReport incident,
  ) {
    final loc = incident.location;
    showModalBottomSheet<void>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      incident.type.label,
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                  StatusBadge.severity(incident.severity),
                ],
              ),
              const SizedBox(height: 8),
              StatusBadge.verification(incident.verificationStatus),
              const SizedBox(height: 6),
              Text(
                'Status: ${incident.incidentStatus.label}',
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                incident.description,
                style: const TextStyle(fontSize: 14, height: 1.35),
              ),
              const SizedBox(height: 12),
              if (loc != null)
                Text(
                  'Location: ${loc.latitude.toStringAsFixed(4)}, ${loc.longitude.toStringAsFixed(4)} (${loc.source.name})',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                  ),
                ),
              const SizedBox(height: 4),
              Text(
                'Reported: ${DateTimeUtils.formatForDisplay(incident.createdAt)}',
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textMuted,
                ),
              ),
              const SizedBox(height: 16),
              if (controller.routesEnabled &&
                  controller.userLocation != null &&
                  loc != null)
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    icon: const Icon(Icons.directions),
                    label: const Text('Route to this hazard'),
                    onPressed: () {
                      Navigator.pop(sheetContext);
                      controller.routeToIncident(incident);
                    },
                  ),
                ),
            ],
          ),
        ),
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
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                OutlinedButton.icon(
                  icon: const Icon(Icons.my_location, size: 16),
                  label: const Text('Acquire GPS Coordinates'),
                  onPressed: controller.refreshLocation,
                ),
                ActionChip(
                  label: const Text('New Delhi'),
                  onPressed: () => controller.setManualLocation(28.6139, 77.2090),
                ),
                ActionChip(
                  label: const Text('Mumbai'),
                  onPressed: () => controller.setManualLocation(19.0760, 72.8777),
                ),
                ActionChip(
                  label: const Text('Bengaluru'),
                  onPressed: () => controller.setManualLocation(12.9716, 77.5946),
                ),
              ],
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

  Widget _buildLegendCard() {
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
            _buildLegendItem(
              const Color(0xFF1565C0),
              'Current GPS Location (Live Fix)',
            ),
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

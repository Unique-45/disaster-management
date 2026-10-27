import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/theme/app_colors.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/app_error_view.dart';
import '../../core/widgets/freshness_badge.dart';
import '../../core/widgets/loading_view.dart';
import '../../models/route_result.dart';
import 'map_controller.dart';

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
            icon: const Icon(Icons.refresh),
            tooltip: 'Recalculate route',
            onPressed: controller.recalculateRoute,
          ),
        ],
      ),
      body: controller.isLoading
          ? const LoadingView(message: 'Calculating safe route and hazards...')
          : controller.errorMessage != null
          ? AppErrorView(
              message: controller.errorMessage!,
              onRetry: controller.loadMapData,
            )
          : Column(
              children: [
                _buildRouteSafetyWarningBanner(controller.currentRoute),
                Expanded(
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      // 1. Map Canvas Simulation / Overlay Info
                      _buildMapVisualPlaceholder(context, controller),
                      const SizedBox(height: 16),

                      // 2. Active Route Card
                      if (controller.currentRoute != null)
                        _buildRouteCard(controller.currentRoute!),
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

  Widget _buildMapVisualPlaceholder(
    BuildContext context,
    MapController controller,
  ) {
    return Container(
      height: 220,
      decoration: BoxDecoration(
        color: const Color(0xFFE0E0E0),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.border),
      ),
      child: Stack(
        children: [
          Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.map, size: 48, color: AppColors.textSecondary),
                const SizedBox(height: 8),
                Text(
                  '${controller.incidents.length} Hazards Mapped Nearby',
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 4),
                const Text(
                  'OpenStreetMap Data • Leaflet / Tile terms compliant',
                  style: TextStyle(fontSize: 10, color: AppColors.textMuted),
                ),
              ],
            ),
          ),
          if (controller.userLocation != null)
            Positioned(
              left: 16,
              bottom: 12,
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  boxShadow: const [
                    BoxShadow(color: Colors.black12, blurRadius: 4),
                  ],
                ),
                child: Row(
                  children: [
                    const Icon(
                      Icons.my_location,
                      size: 14,
                      color: Color(0xFF1565C0),
                    ),
                    const SizedBox(width: 4),
                    Text(
                      'You: ${controller.userLocation!.latitude.toStringAsFixed(3)}, ${controller.userLocation!.longitude.toStringAsFixed(3)}',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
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
                const Text(
                  'Dynamic Route (A* Fallback)',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                ),
                FreshnessBadge(freshness: route.dataFreshness),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                const Icon(
                  Icons.directions_walk,
                  size: 18,
                  color: AppColors.primary,
                ),
                const SizedBox(width: 6),
                Text(
                  '${route.formattedDistance} • Est. ${route.formattedDuration}',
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
            Text(
              'Generated: ${DateTimeUtils.formatRelativeAge(route.generatedAt)}',
              style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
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
            _buildLegendItem(const Color(0xFF1565C0), 'Current GPS Location'),
            _buildLegendItem(
              AppColors.textMuted,
              'Last-known Location (Stale)',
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

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/constants/app_constants.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/app_error_view.dart';
import '../../core/widgets/freshness_badge.dart';
import '../../core/widgets/loading_view.dart';
import '../../core/widgets/offline_banner.dart';
import '../../core/widgets/status_badge.dart';
import 'home_controller.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<HomeController>();

    return Scaffold(
      appBar: AppBar(
        title: const Text(AppConstants.appName),
        actions: [
          IconButton(
            icon: const Icon(Icons.settings_outlined),
            tooltip: 'Settings & Permissions',
            onPressed: () => Navigator.pushNamed(context, '/settings'),
          ),
        ],
      ),
      body: Column(
        children: [
          // Offline & Sync Banner per README §5.1 & §8.5
          OfflineBanner(
            connectivity: controller.connectivity,
            pendingSyncCount: controller.pendingSyncCount,
            onSyncTap: () => controller.syncPendingReports(),
          ),

          Expanded(
            child: controller.isLoading && controller.recentIncidents.isEmpty
                ? const LoadingView(
                    message: 'Loading live emergency updates...',
                  )
                : controller.errorMessage != null &&
                      controller.recentIncidents.isEmpty
                ? AppErrorView(
                    message: controller.errorMessage!,
                    onRetry: controller.loadDashboard,
                  )
                : RefreshIndicator(
                    onRefresh: controller.loadDashboard,
                    child: ListView(
                      padding: const EdgeInsets.all(16.0),
                      children: [
                        // 1. Mandatory Academic Safety Notice per README §1.2 & §5.1
                        _buildSafetyNotice(),
                        const SizedBox(height: 16),

                        // 2. Primary CTA: Report Emergency (Large, accessible, high contrast)
                        _buildReportEmergencyCta(context),
                        const SizedBox(height: 20),

                        // 3. Quick Navigation Shortcuts (Map, My Reports, Alerts, Assistance)
                        _buildQuickNavigation(context, controller),
                        const SizedBox(height: 24),

                        // 4. Active Official & Peer Alerts
                        _buildActiveAlertsSection(context, controller),
                        const SizedBox(height: 24),

                        // 5. Nearby Emergency Incidents
                        _buildNearbyIncidentsSection(context, controller),
                        const SizedBox(height: 24),
                      ],
                    ),
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildSafetyNotice() {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF8E1),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: const Color(0xFFFFD54F)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.shield_outlined, color: Color(0xFFE65100), size: 20),
          const SizedBox(width: 10),
          const Expanded(
            child: Text(
              AppConstants.emergencyServicesNotice,
              style: TextStyle(
                fontSize: 12,
                color: Color(0xFF5D4037),
                height: 1.3,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildReportEmergencyCta(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.primary,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(
            color: AppColors.primary.withValues(alpha: 0.3),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.2),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.emergency_share,
                  color: Colors.white,
                  size: 28,
                ),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Report Emergency',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    Text(
                      'Flood, fire, earthquake, or road blockage',
                      style: TextStyle(color: Colors.white70, fontSize: 12),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          ElevatedButton(
            onPressed: () => Navigator.pushNamed(context, '/report_emergency'),
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.white,
              foregroundColor: AppColors.primary,
              elevation: 0,
            ),
            child: const Text('SUBMIT AN EMERGENCY REPORT'),
          ),
        ],
      ),
    );
  }

  Widget _buildQuickNavigation(
    BuildContext context,
    HomeController controller,
  ) {
    return Row(
      children: [
        Expanded(
          child: _buildNavTile(
            context: context,
            title: 'Hazard Map',
            icon: Icons.map_outlined,
            route: '/map',
            color: const Color(0xFF1565C0),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: _buildNavTile(
            context: context,
            title: 'My Reports',
            icon: Icons.assignment_outlined,
            route: '/my_reports',
            color: const Color(0xFF2E7D32),
            badgeCount: controller.pendingSyncCount > 0
                ? controller.pendingSyncCount
                : null,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: _buildNavTile(
            context: context,
            title: 'Assistance',
            icon: Icons.volunteer_activism_outlined,
            route: '/assistance',
            color: const Color(0xFF6A1B9A),
          ),
        ),
      ],
    );
  }

  Widget _buildNavTile({
    required BuildContext context,
    required String title,
    required IconData icon,
    required String route,
    required Color color,
    int? badgeCount,
  }) {
    return InkWell(
      onTap: () => Navigator.pushNamed(context, route),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 8),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.borderLight),
        ),
        child: Column(
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                Icon(icon, color: color, size: 26),
                if (badgeCount != null)
                  Positioned(
                    right: -8,
                    top: -6,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 5,
                        vertical: 1,
                      ),
                      decoration: const BoxDecoration(
                        color: AppColors.syncPending,
                        shape: BoxShape.circle,
                      ),
                      child: Text(
                        '$badgeCount',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              title,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppColors.textPrimary,
              ),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildActiveAlertsSection(
    BuildContext context,
    HomeController controller,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'Active Warnings & Alerts',
              style: TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.bold,
                color: AppColors.textPrimary,
              ),
            ),
            TextButton(
              onPressed: () => Navigator.pushNamed(context, '/alerts'),
              child: const Text('View All'),
            ),
          ],
        ),
        if (controller.activeAlerts.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(16.0),
              child: Text(
                'No active weather or disaster alerts in this sector.',
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              ),
            ),
          )
        else
          ...controller.activeAlerts.map(
            (alert) => Card(
              margin: const EdgeInsets.only(bottom: 8),
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        StatusBadge.severity(alert.severity),
                        const SizedBox(width: 8),
                        FreshnessBadge(freshness: alert.evaluatedFreshness),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      alert.title,
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      alert.message,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 13,
                      ),
                    ),
                    if (alert.sourceName != null) ...[
                      const SizedBox(height: 6),
                      Text(
                        'Source: ${alert.sourceName}',
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.textMuted,
                          fontStyle: FontStyle.italic,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildNearbyIncidentsSection(
    BuildContext context,
    HomeController controller,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'Nearby Reported Emergencies',
              style: TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.bold,
                color: AppColors.textPrimary,
              ),
            ),
            TextButton(
              onPressed: () =>
                  Navigator.pushNamed(context, '/nearby_incidents'),
              child: const Text('View All'),
            ),
          ],
        ),
        if (controller.recentIncidents.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(16.0),
              child: Text(
                'No incidents reported nearby.',
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              ),
            ),
          )
        else
          ...controller.recentIncidents.map(
            (incident) => Card(
              margin: const EdgeInsets.only(bottom: 8),
              child: ListTile(
                contentPadding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 8,
                ),
                title: Row(
                  children: [
                    Expanded(
                      child: Text(
                        incident.type.label,
                        style: const TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 15,
                        ),
                      ),
                    ),
                    StatusBadge.severity(incident.severity),
                  ],
                ),
                subtitle: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const SizedBox(height: 6),
                    Text(
                      incident.description,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 13),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        StatusBadge.verification(incident.verificationStatus),
                        const Spacer(),
                        Text(
                          incident.location?.ageDescription ?? '',
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                onTap: () => Navigator.pushNamed(
                  context,
                  '/incident_details',
                  arguments: incident.incidentId ?? incident.clientReportId,
                ),
              ),
            ),
          ),
      ],
    );
  }
}

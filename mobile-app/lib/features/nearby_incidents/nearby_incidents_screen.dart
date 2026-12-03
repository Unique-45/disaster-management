import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/app_error_view.dart';
import '../../core/widgets/loading_view.dart';
import '../../core/widgets/status_badge.dart';
import 'nearby_incidents_controller.dart';

class NearbyIncidentsScreen extends StatelessWidget {
  const NearbyIncidentsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<NearbyIncidentsController>();

    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: const Text('Nearby Incidents'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: controller.loadIncidents,
          ),
        ],
      ),
      body: Column(
        children: [
          if (controller.lastUpdatedAt != null)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              color: AppColors.surfaceVariant,
              child: Row(
                children: [
                  const Icon(
                    Icons.update,
                    size: 14,
                    color: AppColors.textSecondary,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    'Updated: ${DateTimeUtils.formatRelativeAge(controller.lastUpdatedAt)}',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
          Expanded(
            child: controller.isLoading && controller.incidents.isEmpty
                ? const LoadingView(message: 'Scanning for nearby incidents...')
                : controller.errorMessage != null &&
                      controller.incidents.isEmpty
                ? AppErrorView(
                    message: controller.errorMessage!,
                    onRetry: controller.loadIncidents,
                  )
                : controller.incidents.isEmpty
                ? const Center(
                    child: Padding(
                      padding: EdgeInsets.all(24.0),
                      child: Text(
                        'No emergencies reported in your area.',
                        style: TextStyle(color: AppColors.textSecondary),
                      ),
                    ),
                  )
                : RefreshIndicator(
                    onRefresh: controller.loadIncidents,
                    child: ListView.separated(
                      padding: CitizenScaffold.pageInsets,
                      itemCount: controller.incidents.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 12),
                      itemBuilder: (context, index) {
                        final item = controller.incidents[index];
                        return Card(
                          child: ListTile(
                            contentPadding: const EdgeInsets.all(16),
                            title: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    item.type.label,
                                    style: const TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ),
                                StatusBadge.severity(item.severity),
                              ],
                            ),
                            subtitle: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const SizedBox(height: 8),
                                Text(
                                  item.description,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 13),
                                ),
                                const SizedBox(height: 10),
                                Wrap(
                                  spacing: 8,
                                  children: [
                                    StatusBadge.verification(
                                      item.verificationStatus,
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  'Location: ${item.location?.source.label ?? "Unavailable"} • ${item.location?.ageDescription ?? ""}',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                              ],
                            ),
                            onTap: () => Navigator.pushNamed(
                              context,
                              '/incident_details',
                              arguments: item.incidentId ?? item.clientReportId,
                            ),
                          ),
                        );
                      },
                    ),
                  ),
          ),
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/theme/app_colors.dart';
import '../../data/remote/api_client.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/app_error_view.dart';
import '../../core/widgets/freshness_badge.dart';
import '../../core/widgets/loading_view.dart';
import '../../core/widgets/status_badge.dart';
import '../../models/sync_state.dart';
import 'alerts_controller.dart';

class AlertsScreen extends StatelessWidget {
  const AlertsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AlertsController>();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Disaster & Weather Alerts'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh weather warnings',
            onPressed: controller.loadAlerts,
          ),
        ],
      ),
      bottomNavigationBar: context.read<ApiClient?>() == null
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Wrap(
                  spacing: 8,
                  alignment: WrapAlignment.center,
                  children: [
                    OutlinedButton.icon(
                      icon: const Icon(Icons.campaign_outlined),
                      label: const Text('Area disaster alerts'),
                      onPressed: () =>
                          Navigator.pushNamed(context, '/area_alerts'),
                    ),
                    OutlinedButton.icon(
                      icon: const Icon(Icons.wb_cloudy_outlined),
                      label: const Text('Local weather'),
                      onPressed: () => Navigator.pushNamed(context, '/weather'),
                    ),
                  ],
                ),
              ),
            ),
      body: controller.isLoading && controller.alerts.isEmpty
          ? const LoadingView(message: 'Retrieving alerts…')
          : controller.errorMessage != null && controller.alerts.isEmpty
          ? AppErrorView(
              message: controller.errorMessage!,
              onRetry: controller.loadAlerts,
            )
          : controller.alerts.isEmpty
          ? const Center(
              child: Text(
                'The alert feed returned no alerts.',
                style: TextStyle(color: AppColors.textSecondary),
              ),
            )
          : RefreshIndicator(
              onRefresh: controller.loadAlerts,
              child: ListView.separated(
                padding: const EdgeInsets.all(16),
                itemCount:
                    controller.alerts.length +
                    (controller.showingCache ? 1 : 0),
                separatorBuilder: (_, _) => const SizedBox(height: 12),
                itemBuilder: (context, index) {
                  if (index == 0 && controller.showingCache) {
                    final lastRead = controller.lastSuccessfulRead;
                    return ListTile(
                      leading: const Icon(Icons.cloud_off),
                      title: const Text('Showing saved alerts'),
                      subtitle: Text(
                        [
                          controller.errorMessage ??
                              'The source could not be refreshed.',
                          if (lastRead != null)
                            'Last successful check: ${DateTimeUtils.formatForDisplay(lastRead)}',
                        ].join(' '),
                      ),
                    );
                  }
                  final alert = controller
                      .alerts[controller.showingCache ? index - 1 : index];
                  final isOfficial = alert.sourceType.isOfficial;

                  return Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16.0),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      alert.title,
                                      style: const TextStyle(
                                        fontSize: 16,
                                        fontWeight: FontWeight.bold,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Row(
                                      children: [
                                        Icon(
                                          isOfficial
                                              ? Icons.verified
                                              : Icons.bluetooth_searching,
                                          size: 13,
                                          color: isOfficial
                                              ? const Color(0xFF1565C0)
                                              : const Color(0xFF6A1B9A),
                                        ),
                                        const SizedBox(width: 4),
                                        Expanded(
                                          child: Text(
                                            alert.sourceType.label,
                                            style: TextStyle(
                                              fontSize: 12,
                                              fontWeight: FontWeight.w600,
                                              color: isOfficial
                                                  ? const Color(0xFF1565C0)
                                                  : const Color(0xFF6A1B9A),
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                              StatusBadge.severity(alert.severity),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Text(
                            alert.message,
                            style: const TextStyle(fontSize: 14, height: 1.3),
                          ),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 6,
                            children: [
                              FreshnessBadge(
                                freshness:
                                    controller.showingCache &&
                                        alert.evaluatedFreshness ==
                                            FreshnessState.current
                                    ? FreshnessState.cached
                                    : alert.evaluatedFreshness,
                              ),
                              if (alert.area != null)
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 4,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AppColors.surfaceVariant,
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: Text(
                                    'Area: ${alert.area!}',
                                    style: const TextStyle(
                                      fontSize: 11,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          if (alert.sourceName != null)
                            Text('Source: ${alert.sourceName}'),
                          if (alert.receivedAt.millisecondsSinceEpoch > 0)
                            Text(
                              'Source retrieved: ${DateTimeUtils.formatForDisplay(alert.receivedAt)}',
                            ),
                          if (alert.issuedAt != null)
                            Text(
                              'Issued: ${DateTimeUtils.formatForDisplay(alert.issuedAt)}'
                              '${alert.validUntil != null ? " • Valid until: ${DateTimeUtils.formatTimeOnly(alert.validUntil)}" : ""}',
                              style: const TextStyle(
                                fontSize: 11,
                                color: AppColors.textMuted,
                              ),
                            ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
    );
  }
}

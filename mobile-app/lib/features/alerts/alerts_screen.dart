import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/theme/app_colors.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/app_error_view.dart';
import '../../core/widgets/freshness_badge.dart';
import '../../core/widgets/loading_view.dart';
import '../../core/widgets/status_badge.dart';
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
            onPressed: controller.loadAlerts,
          ),
        ],
      ),
      body: controller.isLoading && controller.alerts.isEmpty
          ? const LoadingView(
              message: 'Retrieving official and peer warnings...',
            )
          : controller.errorMessage != null && controller.alerts.isEmpty
          ? AppErrorView(
              message: controller.errorMessage!,
              onRetry: controller.loadAlerts,
            )
          : controller.alerts.isEmpty
          ? const Center(
              child: Text(
                'No alerts active currently.',
                style: TextStyle(color: AppColors.textSecondary),
              ),
            )
          : RefreshIndicator(
              onRefresh: controller.loadAlerts,
              child: ListView.separated(
                padding: const EdgeInsets.all(16),
                itemCount: controller.alerts.length,
                separatorBuilder: (_, _) => const SizedBox(height: 12),
                itemBuilder: (context, index) {
                  final alert = controller.alerts[index];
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
                                freshness: alert.evaluatedFreshness,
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

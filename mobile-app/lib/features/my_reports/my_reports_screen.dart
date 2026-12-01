import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/theme/app_colors.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/app_error_view.dart';
import '../../core/widgets/loading_view.dart';
import '../../core/widgets/status_badge.dart';
import '../../models/sync_state.dart';
import 'my_reports_controller.dart';

class MyReportsScreen extends StatelessWidget {
  const MyReportsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<MyReportsController>();

    return Scaffold(
      appBar: AppBar(
        title: const Text('My Reports'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh reports',
            onPressed: controller.loadReports,
          ),
        ],
      ),
      body: controller.isLoading && controller.reports.isEmpty
          ? const LoadingView(message: 'Loading your reports...')
          : controller.errorMessage != null && controller.reports.isEmpty
          ? AppErrorView(
              message: controller.errorMessage!,
              onRetry: controller.loadReports,
            )
          : controller.reports.isEmpty
          ? _buildEmptyState(context)
          : RefreshIndicator(
              onRefresh: controller.loadReports,
              child: ListView.separated(
                padding: const EdgeInsets.all(16),
                itemCount: controller.reports.length,
                separatorBuilder: (_, _) => const SizedBox(height: 12),
                itemBuilder: (context, index) {
                  final report = controller.reports[index];
                  final idLabel = report.incidentId != null
                      ? 'Server ID: ${report.incidentId}'
                      : 'Local ID: ${report.clientReportId.substring(0, 8)}...';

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
                                      report.type.label,
                                      style: const TextStyle(
                                        fontSize: 16,
                                        fontWeight: FontWeight.bold,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      idLabel,
                                      style: const TextStyle(
                                        fontSize: 11,
                                        color: AppColors.textMuted,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              StatusBadge.severity(report.severity),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            report.description,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 13),
                          ),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 6,
                            children: [
                              StatusBadge.syncState(report.syncState),
                              StatusBadge.verification(
                                report.verificationStatus,
                              ),
                            ],
                          ),
                          if (report.incidentId != null &&
                              report.syncState == SyncState.serverAcknowledged)
                            TextButton(
                              onPressed: () => Navigator.pushNamed(
                                context, '/incident_details',
                                arguments: report.incidentId,
                              ),
                              child: Text('View incident · ${report.incidentStatus.label}'),
                            ),
                          if (report.attempts >= 10 && report.syncState == SyncState.retryRequired)
                            const Text('Automatic retries paused. Retry Sync keeps the same submission ID.'),
                          if (report.photoLocalPath != null && report.photoUploadId == null)
                            const Text('Photo has no backend upload receipt.'),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              const Icon(
                                Icons.access_time,
                                size: 13,
                                color: AppColors.textMuted,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                DateTimeUtils.formatForDisplay(
                                  report.createdAt,
                                ),
                                style: const TextStyle(
                                  fontSize: 11,
                                  color: AppColors.textMuted,
                                ),
                              ),
                              const Spacer(),
                              if (report.syncState == SyncState.pending ||
                                  report.syncState == SyncState.retryRequired)
                                TextButton.icon(
                                  onPressed: () => controller.retrySync(
                                    report.clientReportId,
                                  ),
                                  icon: const Icon(Icons.sync, size: 14),
                                  label: const Text(
                                    'Retry Sync',
                                    style: TextStyle(fontSize: 12),
                                  ),
                                ),
                            ],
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

  Widget _buildEmptyState(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32.0),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.assignment_outlined,
              size: 64,
              color: AppColors.textMuted,
            ),
            const SizedBox(height: 16),
            const Text(
              'No Reports Submitted',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            const Text(
              'Emergencies you record on this phone will be listed here with their local and server synchronization status.',
              style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 24),
            ElevatedButton(
              onPressed: () =>
                  Navigator.pushNamed(context, '/report_emergency'),
              child: const Text('REPORT AN EMERGENCY'),
            ),
          ],
        ),
      ),
    );
  }
}

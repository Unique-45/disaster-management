import 'package:flutter/material.dart';

import '../../models/emergency.dart';
import '../../models/sync_state.dart';
import '../theme/app_colors.dart';

class StatusBadge extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color foregroundColor;
  final Color backgroundColor;

  const StatusBadge({
    super.key,
    required this.label,
    required this.icon,
    required this.foregroundColor,
    required this.backgroundColor,
  });

  factory StatusBadge.severity(Severity severity) {
    return switch (severity) {
      Severity.low => const StatusBadge(
        label: 'Low Severity',
        icon: Icons.info_outline,
        foregroundColor: AppColors.severityLow,
        backgroundColor: Color(0xFFE8F5E9),
      ),
      Severity.moderate => const StatusBadge(
        label: 'Moderate Severity',
        icon: Icons.warning_amber_rounded,
        foregroundColor: AppColors.severityModerate,
        backgroundColor: Color(0xFFFFF3E0),
      ),
      Severity.high => const StatusBadge(
        label: 'High Severity',
        icon: Icons.warning_rounded,
        foregroundColor: AppColors.severityHigh,
        backgroundColor: Color(0xFFFBE9E7),
      ),
      Severity.critical => const StatusBadge(
        label: 'Critical Severity',
        icon: Icons.dangerous_rounded,
        foregroundColor: AppColors.severityCritical,
        backgroundColor: Color(0xFFFFEBEE),
      ),
      Severity.unknown => const StatusBadge(
        label: 'Unknown Severity',
        icon: Icons.help_outline,
        foregroundColor: AppColors.severityUnknown,
        backgroundColor: Color(0xFFECEFF1),
      ),
    };
  }

  factory StatusBadge.syncState(SyncState state) {
    return switch (state) {
      SyncState.localOnly => const StatusBadge(
        label: 'Saved on phone',
        icon: Icons.phone_android,
        foregroundColor: AppColors.textSecondary,
        backgroundColor: Color(0xFFECEFF1),
      ),
      SyncState.pending => const StatusBadge(
        label: 'Waiting to sync',
        icon: Icons.sync_problem,
        foregroundColor: AppColors.syncPending,
        backgroundColor: Color(0xFFFFF3E0),
      ),
      SyncState.sending => const StatusBadge(
        label: 'Sending...',
        icon: Icons.sync,
        foregroundColor: AppColors.syncPending,
        backgroundColor: Color(0xFFFFF8E1),
      ),
      SyncState.serverAcknowledged => const StatusBadge(
        label: 'Server Acknowledged',
        icon: Icons.cloud_done_outlined,
        foregroundColor: AppColors.syncAcknowledged,
        backgroundColor: Color(0xFFE3F2FD),
      ),
      SyncState.retryRequired => const StatusBadge(
        label: 'Sync failed — retry available',
        icon: Icons.replay,
        foregroundColor: AppColors.offline,
        backgroundColor: Color(0xFFFFEBEE),
      ),
      SyncState.failedPermanently => const StatusBadge(
        label: 'Failed permanently',
        icon: Icons.error_outline,
        foregroundColor: AppColors.offline,
        backgroundColor: Color(0xFFFFEBEE),
      ),
    };
  }

  factory StatusBadge.verification(VerificationStatus status) {
    return switch (status) {
      VerificationStatus.unverified => const StatusBadge(
        label: 'Unverified Report',
        icon: Icons.report_problem_outlined,
        foregroundColor: Color(0xFFE65100),
        backgroundColor: Color(0xFFFFF3E0),
      ),
      VerificationStatus.underReview => const StatusBadge(
        label: 'Under Review',
        icon: Icons.hourglass_top_rounded,
        foregroundColor: Color(0xFF1565C0),
        backgroundColor: Color(0xFFE3F2FD),
      ),
      VerificationStatus.verified => const StatusBadge(
        label: 'Verified by Authorities',
        icon: Icons.verified_user_outlined,
        foregroundColor: Color(0xFF2E7D32),
        backgroundColor: Color(0xFFE8F5E9),
      ),
      VerificationStatus.disputed => const StatusBadge(
        label: 'Disputed Report',
        icon: Icons.cancel_outlined,
        foregroundColor: Color(0xFFC62828),
        backgroundColor: Color(0xFFFFEBEE),
      ),
      VerificationStatus.rejected => const StatusBadge(
        label: 'Rejected',
        icon: Icons.close,
        foregroundColor: Color(0xFF546E7A),
        backgroundColor: Color(0xFFECEFF1),
      ),
      VerificationStatus.unknown => const StatusBadge(
        label: 'Status Unknown',
        icon: Icons.help_outline,
        foregroundColor: Color(0xFF546E7A),
        backgroundColor: Color(0xFFECEFF1),
      ),
    };
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: foregroundColor.withValues(alpha: 0.3),
          width: 1,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: foregroundColor),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              label,
              style: TextStyle(
                color: foregroundColor,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

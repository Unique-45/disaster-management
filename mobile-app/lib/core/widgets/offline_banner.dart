import 'package:flutter/material.dart';

import '../../models/sync_state.dart';
import '../theme/app_colors.dart';

class OfflineBanner extends StatelessWidget {
  final ConnectivityStatus connectivity;
  final int pendingSyncCount;
  final VoidCallback? onSyncTap;

  const OfflineBanner({
    super.key,
    required this.connectivity,
    this.pendingSyncCount = 0,
    this.onSyncTap,
  });

  @override
  Widget build(BuildContext context) {
    if (connectivity == ConnectivityStatus.online && pendingSyncCount == 0) {
      return const SizedBox.shrink();
    }

    final isOffline = connectivity == ConnectivityStatus.offline;
    final bgColor = isOffline
        ? const Color(0xFFFFEBEE)
        : const Color(0xFFFFF3E0);
    final fgColor = isOffline ? AppColors.offline : AppColors.syncPending;
    final icon = isOffline
        ? Icons.wifi_off_rounded
        : Icons.sync_problem_rounded;

    final message = isOffline
        ? 'Offline · Check each report for its saved or pending status'
        : 'Connection uncertain — Pending synchronization';

    return Container(
      width: double.infinity,
      color: bgColor,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: SafeArea(
        top: false,
        bottom: false,
        child: Row(
          children: [
            Icon(icon, size: 18, color: fgColor),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                message,
                style: TextStyle(
                  color: fgColor,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            if (pendingSyncCount > 0) ...[
              const SizedBox(width: 8),
              InkWell(
                onTap: onSyncTap,
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: fgColor,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    '$pendingSyncCount Pending',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';

import '../../models/sync_state.dart';
import '../theme/app_colors.dart';

class FreshnessBadge extends StatelessWidget {
  final FreshnessState freshness;
  final String? customLabel;

  const FreshnessBadge({super.key, required this.freshness, this.customLabel});

  @override
  Widget build(BuildContext context) {
    final (label, icon, fg, bg) = switch (freshness) {
      FreshnessState.current => (
        customLabel ?? 'Live / Current',
        Icons.check_circle_outline,
        AppColors.freshnessCurrent,
        const Color(0xFFE8F5E9),
      ),
      FreshnessState.cached => (
        customLabel ?? 'Cached Data',
        Icons.schedule_rounded,
        AppColors.freshnessCached,
        const Color(0xFFFFF3E0),
      ),
      FreshnessState.stale => (
        customLabel ?? 'Stale — Information may have changed',
        Icons.history_toggle_off_rounded,
        AppColors.freshnessStale,
        const Color(0xFFFFEBEE),
      ),
      FreshnessState.expired => (
        customLabel ?? 'Expired Alert',
        Icons.event_busy_rounded,
        AppColors.freshnessExpired,
        const Color(0xFFECEFF1),
      ),
      FreshnessState.unknown => (
        customLabel ?? 'Freshness Unknown',
        Icons.help_outline,
        AppColors.textMuted,
        const Color(0xFFECEFF1),
      ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: fg.withValues(alpha: 0.3)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: fg),
          const SizedBox(width: 4),
          Text(
            label,
            style: TextStyle(
              color: fg,
              fontSize: 11,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

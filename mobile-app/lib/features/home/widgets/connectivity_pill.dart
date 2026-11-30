import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../core/theme/app_tokens.dart';
import '../../../models/sync_state.dart';

/// Green / amber connectivity indicator pill shown in the home header.
///
/// Reads [ConnectivityStatus] from the existing model — no logic changes.
/// Shows pending-sync count when offline so the user knows queued data exists.
class ConnectivityPill extends StatelessWidget {
  final ConnectivityStatus connectivity;
  final int pendingSyncCount;

  const ConnectivityPill({
    super.key,
    required this.connectivity,
    required this.pendingSyncCount,
  });

  @override
  Widget build(BuildContext context) {
    final isOnline = connectivity == ConnectivityStatus.online;
    final isUncertain = connectivity == ConnectivityStatus.uncertain;

    final Color dotColor = isOnline
        ? AppTokens.successGreen
        : AppTokens.amberDark;
    final Color bgColor = isOnline ? AppTokens.greenSoft : AppTokens.amberSoft;

    final String label;
    if (isOnline) {
      label = 'Online';
    } else if (isUncertain) {
      label = 'Uncertain';
    } else {
      label = pendingSyncCount > 0
          ? 'Offline · $pendingSyncCount pending'
          : 'Offline · saved data';
    }

    return Semantics(
      label: 'Network status: $label',
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: bgColor,
          borderRadius: BorderRadius.circular(AppTokens.radiusPill),
          border: Border.all(color: dotColor.withValues(alpha: 0.25)),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 7,
              height: 7,
              decoration: BoxDecoration(
                color: dotColor,
                shape: BoxShape.circle,
              ),
            ),
            const SizedBox(width: 5),
            Text(
              label,
              style: GoogleFonts.plusJakartaSans(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: dotColor,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

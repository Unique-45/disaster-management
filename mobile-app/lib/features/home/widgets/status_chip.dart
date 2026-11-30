import 'package:flutter/material.dart';

import '../../../core/theme/app_tokens.dart';
import '../../../models/emergency.dart';

/// Compact coloured chip showing the verification / review status of an
/// incident.
///
/// Honest labels are preserved from the existing [VerificationStatus] enum —
/// no label is softened or removed.
class StatusChip extends StatelessWidget {
  final VerificationStatus status;

  const StatusChip({super.key, required this.status});

  @override
  Widget build(BuildContext context) {
    final (label, bg, fg) = _resolve(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppTokens.radiusPill),
      ),
      child: Text(label, style: AppTokens.chipLabel(color: fg)),
    );
  }

  static (String, Color, Color) _resolve(VerificationStatus status) =>
      switch (status) {
        VerificationStatus.verified => (
          'Verified',
          AppTokens.greenSoft,
          AppTokens.successGreen,
        ),
        VerificationStatus.underReview => (
          'In review',
          AppTokens.infoBlueSoft,
          AppTokens.infoBlueDark,
        ),
        VerificationStatus.unverified => (
          'Unverified',
          AppTokens.amberSoft,
          AppTokens.amberDark,
        ),
        VerificationStatus.disputed => (
          'Disputed',
          AppTokens.redSoft,
          AppTokens.redDark,
        ),
        VerificationStatus.rejected => (
          'Rejected',
          const Color(0xFFECEFF1),
          const Color(0xFF546E7A),
        ),
        VerificationStatus.unknown => (
          'Unknown',
          const Color(0xFFECEFF1),
          const Color(0xFF546E7A),
        ),
      };
}

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../models/profile_models.dart';
import '../theme/profile_colors.dart';

/// Visually prominent Reward Wallet card.
///
/// Features:
/// - Total reward points counter.
/// - Current contributor tier badge (e.g. Silver Contributor).
/// - Next tier target indicator (e.g. Gold Contributor).
/// - Progress bar with milestone indicators.
/// - Watermark medal motif.
/// - Prominent 'View Reward History' action button.
class RewardWalletCard extends StatelessWidget {
  final RewardWallet wallet;
  final VoidCallback onViewHistory;

  const RewardWalletCard({
    super.key,
    required this.wallet,
    required this.onViewHistory,
  });

  @override
  Widget build(BuildContext context) {
    final numberFormat = NumberFormat('#,###');
    final formattedPoints = numberFormat.format(wallet.totalPoints);
    final formattedRemaining = numberFormat.format(wallet.pointsToNextLevel);
    final formattedTarget = numberFormat.format(wallet.nextLevelTargetPoints);
    final progressPercentage = (wallet.progress * 100).toStringAsFixed(1);

    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        color: ProfileColors.cardBackground,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: ProfileColors.divider),
        boxShadow: const [
          BoxShadow(
            color: Color(0x06000000),
            blurRadius: 10,
            offset: Offset(0, 4),
          ),
        ],
      ),
      child: Stack(
        children: [
          // Subtle Star Medal Watermark on the right side
          Positioned(
            right: 12,
            top: 48,
            child: Opacity(
              opacity: 0.14,
              child: Icon(
                Icons.workspace_premium_rounded,
                size: 78,
                color: ProfileColors.goldAccent,
              ),
            ),
          ),

          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // ── Top Row: Title + Contributor Badge ────────────────────────
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(2),
                      child: const Icon(
                        Icons.emoji_events_rounded,
                        color: ProfileColors.goldAccent,
                        size: 26,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: const [
                          Text(
                            'Reward Wallet',
                            style: TextStyle(
                              fontSize: 16.5,
                              fontWeight: FontWeight.w700,
                              color: ProfileColors.mainText,
                            ),
                          ),
                          SizedBox(height: 2),
                          Text(
                            'Your contribution makes communities safer',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: ProfileColors.secondaryText,
                            ),
                          ),
                        ],
                      ),
                    ),
                    // Contributor level badge pill
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: ProfileColors.softBlue,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: ProfileColors.divider),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.military_tech_rounded,
                            size: 15,
                            color: wallet.currentLevel.iconColor,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            wallet.currentLevel.contributorTitle,
                            style: const TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w600,
                              color: ProfileColors.mainText,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),

                // ── Points + Next Level Indicator ─────────────────────────────
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  crossAxisAlignment: CrossAxisAlignment.baseline,
                  textBaseline: TextBaseline.alphabetic,
                  children: [
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.baseline,
                      textBaseline: TextBaseline.alphabetic,
                      children: [
                        Text(
                          formattedPoints,
                          style: const TextStyle(
                            fontSize: 28,
                            fontWeight: FontWeight.w800,
                            color: ProfileColors.primaryBlue,
                            letterSpacing: -0.5,
                          ),
                        ),
                        const SizedBox(width: 6),
                        const Text(
                          'Points',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: ProfileColors.primaryBlue,
                          ),
                        ),
                      ],
                    ),
                    if (wallet.nextLevel != null) ...[
                      Flexible(
                        child: RichText(
                          textAlign: TextAlign.end,
                          text: TextSpan(
                            style: const TextStyle(
                              fontSize: 12,
                              color: ProfileColors.secondaryText,
                            ),
                            children: [
                              const TextSpan(text: 'Next Level: '),
                              TextSpan(
                                text: wallet.nextLevel!.contributorTitle,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  color: ProfileColors.goldAccent,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 8),

                // ── Progress Bar ──────────────────────────────────────────────
                LayoutBuilder(
                  builder: (context, constraints) {
                    final progressWidth =
                        constraints.maxWidth * wallet.progress;
                    return Stack(
                      children: [
                        // Background track
                        Container(
                          height: 7,
                          width: double.infinity,
                          decoration: BoxDecoration(
                            color: ProfileColors.lightBlue,
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                        // Active progress fill
                        Container(
                          height: 7,
                          width: progressWidth,
                          decoration: BoxDecoration(
                            color: ProfileColors.primaryBlue,
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                      ],
                    );
                  },
                ),
                const SizedBox(height: 6),

                // ── Progress Labels ───────────────────────────────────────────
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (wallet.nextLevel != null) ...[
                      Expanded(
                        child: Text(
                          '$formattedRemaining points to reach ${wallet.nextLevel!.label} level',
                          style: const TextStyle(
                            fontSize: 11,
                            color: ProfileColors.secondaryText,
                            fontWeight: FontWeight.w400,
                          ),
                        ),
                      ),
                    ] else ...[
                      const Expanded(
                        child: Text(
                          'Highest contributor level achieved!',
                          style: TextStyle(
                            fontSize: 11,
                            color: ProfileColors.success,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                    ],
                    const SizedBox(width: 8),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(
                          '$progressPercentage%',
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: ProfileColors.mainText,
                          ),
                        ),
                        const SizedBox(height: 1),
                        Text(
                          '$formattedTarget points',
                          style: const TextStyle(
                            fontSize: 10.5,
                            color: ProfileColors.secondaryText,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 14),

                // ── View Reward History Action Button ────────────────────────
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: onViewHistory,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: ProfileColors.primaryBlue,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: const [
                        Icon(
                          Icons.history_rounded,
                          size: 18,
                          color: Colors.white,
                        ),
                        SizedBox(width: 8),
                        Text(
                          'View Reward History',
                          style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 0.1,
                          ),
                        ),
                        SizedBox(width: 4),
                        Icon(
                          Icons.chevron_right_rounded,
                          size: 18,
                          color: Colors.white,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

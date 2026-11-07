import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../profile_controller.dart';
import '../theme/profile_colors.dart';

/// Screen displaying the user's reward points history and approved activity transactions.
class RewardHistoryScreen extends StatelessWidget {
  const RewardHistoryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<ProfileController>();
    final wallet = controller.wallet;
    final transactions = controller.rewardHistory;
    final numberFormat = NumberFormat('#,###');
    final dateFormat = DateFormat('dd MMM yyyy, HH:mm');

    return Scaffold(
      backgroundColor: ProfileColors.mainBackground,
      appBar: AppBar(
        title: const Text(
          'Reward History',
          style: TextStyle(
            color: ProfileColors.mainText,
            fontWeight: FontWeight.w700,
            fontSize: 18,
          ),
        ),
        backgroundColor: Colors.white,
        elevation: 0,
        iconTheme: const IconThemeData(color: ProfileColors.mainText),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(color: ProfileColors.divider, height: 1),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: controller.refreshProfile,
        color: ProfileColors.primaryBlue,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // ── Summary Banner Card ──────────────────────────────────────────
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: ProfileColors.primaryBlue,
                borderRadius: BorderRadius.circular(16),
                boxShadow: const [
                  BoxShadow(
                    color: Color(0x18426A9B),
                    blurRadius: 12,
                    offset: Offset(0, 4),
                  ),
                ],
              ),
              child: Row(
                children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.18),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.emoji_events_rounded,
                      color: ProfileColors.goldAccent,
                      size: 28,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Total Points Earned',
                          style: TextStyle(
                            color: Colors.white70,
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${numberFormat.format(wallet.totalPoints)} Points',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      wallet.currentLevel.contributorTitle,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // ── Section Title ────────────────────────────────────────────────
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Recent Transactions',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: ProfileColors.mainText,
                  ),
                ),
                Text(
                  '${transactions.length} activities',
                  style: const TextStyle(
                    fontSize: 12,
                    color: ProfileColors.secondaryText,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            // ── Transactions List ────────────────────────────────────────────
            if (transactions.isEmpty) ...[
              Container(
                padding: const EdgeInsets.all(32),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: ProfileColors.divider),
                ),
                child: Column(
                  children: const [
                    Icon(
                      Icons.history_toggle_off_rounded,
                      size: 48,
                      color: ProfileColors.secondaryText,
                    ),
                    SizedBox(height: 12),
                    Text(
                      'No reward transactions yet',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: ProfileColors.mainText,
                      ),
                    ),
                    SizedBox(height: 4),
                    Text(
                      'Submit reports and verify community alerts to earn points.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 12,
                        color: ProfileColors.secondaryText,
                      ),
                    ),
                  ],
                ),
              ),
            ] else ...[
              ...transactions.map((tx) {
                return Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: ProfileColors.cardBackground,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: ProfileColors.divider),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: tx.isVerified
                              ? const Color(0xFFE8F5E9)
                              : ProfileColors.softBlue,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Icon(
                          tx.isVerified
                              ? Icons.verified_outlined
                              : Icons.schedule_outlined,
                          size: 20,
                          color: tx.isVerified
                              ? ProfileColors.success
                              : ProfileColors.primaryBlue,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              tx.activityName,
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                                color: ProfileColors.mainText,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              dateFormat.format(tx.date),
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: ProfileColors.secondaryText,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(
                            '+${tx.pointsEarned} pts',
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                              color: ProfileColors.primaryBlue,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: tx.isVerified
                                  ? const Color(0xFFE8F5E9)
                                  : const Color(0xFFFFF3E0),
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Text(
                              tx.isVerified ? 'Verified' : 'Pending',
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w600,
                                color: tx.isVerified
                                    ? ProfileColors.success
                                    : const Color(0xFFE65100),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                );
              }),
            ],
          ],
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';

import '../models/profile_models.dart';
import '../theme/profile_colors.dart';

/// Contribution statistics section showing submitted reports, verified reports,
/// and poll participations in 3 clean cards.
class ContributionStatsSection extends StatelessWidget {
  final ContributionStats stats;
  final VoidCallback? onFilterTap;

  const ContributionStatsSection({
    super.key,
    required this.stats,
    this.onFilterTap,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Section Header
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'My Contribution',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w700,
                color: ProfileColors.mainText,
              ),
            ),
            InkWell(
              onTap: onFilterTap,
              borderRadius: BorderRadius.circular(8),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                child: Row(
                  children: const [
                    Text(
                      'Lifetime',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w500,
                        color: ProfileColors.secondaryText,
                      ),
                    ),
                    SizedBox(width: 2),
                    Icon(
                      Icons.keyboard_arrow_down_rounded,
                      size: 16,
                      color: ProfileColors.secondaryText,
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),

        // 3 Cards Row
        Row(
          children: [
            Expanded(
              child: _StatCard(
                icon: Icons.article_outlined,
                iconColor: ProfileColors.primaryBlue,
                iconBgColor: ProfileColors.lightBlue,
                value: stats.reportsSubmitted.toString().padLeft(2, '0'),
                label: 'Reports\nSubmitted',
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _StatCard(
                icon: Icons.verified_outlined,
                iconColor: ProfileColors.success,
                iconBgColor: const Color(0xFFE8F5E9),
                value: stats.verifiedReports.toString().padLeft(2, '0'),
                label: 'Verified\nReports',
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _StatCard(
                icon: Icons.groups_outlined,
                iconColor: const Color(0xFF5C6BC0),
                iconBgColor: const Color(0xFFEEF0FA),
                value: stats.pollsParticipated.toString().padLeft(2, '0'),
                label: 'Polls\nParticipated',
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _StatCard extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final Color iconBgColor;
  final String value;
  final String label;

  const _StatCard({
    required this.icon,
    required this.iconColor,
    required this.iconBgColor,
    required this.value,
    required this.label,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
      decoration: BoxDecoration(
        color: ProfileColors.cardBackground,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: ProfileColors.divider),
        boxShadow: const [
          BoxShadow(
            color: Color(0x04000000),
            blurRadius: 8,
            offset: Offset(0, 2),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: iconBgColor,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(
                  icon,
                  size: 18,
                  color: iconColor,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  value,
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w700,
                    color: ProfileColors.mainText,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w500,
              color: ProfileColors.secondaryText,
              height: 1.25,
            ),
          ),
        ],
      ),
    );
  }
}

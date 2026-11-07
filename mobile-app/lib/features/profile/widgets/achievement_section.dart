import 'package:flutter/material.dart';

import '../models/profile_models.dart';
import '../theme/profile_colors.dart';

/// Achievements showcase section displaying the 4 core contributor badges
/// matching the exact visual styling of the reference design.
class AchievementSection extends StatelessWidget {
  final List<Achievement> achievements;
  final VoidCallback onViewAll;

  const AchievementSection({
    super.key,
    required this.achievements,
    required this.onViewAll,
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
              'Achievements',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w700,
                color: ProfileColors.mainText,
              ),
            ),
            InkWell(
              onTap: onViewAll,
              borderRadius: BorderRadius.circular(8),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                child: Row(
                  children: const [
                    Text(
                      'View All',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: ProfileColors.primaryBlue,
                      ),
                    ),
                    SizedBox(width: 2),
                    Icon(
                      Icons.chevron_right_rounded,
                      size: 18,
                      color: ProfileColors.primaryBlue,
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),

        // 4 Achievement Badges Row
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: achievements.take(4).map((achievement) {
            return Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 3),
                child: _AchievementCard(achievement: achievement),
              ),
            );
          }).toList(),
        ),
      ],
    );
  }
}

class _AchievementCard extends StatelessWidget {
  final Achievement achievement;

  const _AchievementCard({required this.achievement});

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: const BoxConstraints(minHeight: 124),
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 10),
      decoration: BoxDecoration(
        color: ProfileColors.cardBackground,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: ProfileColors.divider),
        boxShadow: const [
          BoxShadow(
            color: Color(0x05000000),
            blurRadius: 8,
            offset: Offset(0, 2),
          ),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // Custom Enhanced Illustrated Badge
          _BadgeIconView(achievement: achievement),
          const SizedBox(height: 8),

          // Title
          Text(
            achievement.title,
            textAlign: TextAlign.center,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: ProfileColors.mainText,
              height: 1.15,
            ),
          ),
          const SizedBox(height: 4),

          // Subtitle / Requirement
          Text(
            achievement.description,
            textAlign: TextAlign.center,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 8.5,
              fontWeight: FontWeight.w400,
              color: ProfileColors.secondaryText,
              height: 1.2,
            ),
          ),
        ],
      ),
    );
  }
}

class _BadgeIconView extends StatelessWidget {
  final Achievement achievement;

  const _BadgeIconView({required this.achievement});

  @override
  Widget build(BuildContext context) {
    // 1. First Responder (Warm laurel wreath + siren)
    if (achievement.id == 'first_responder') {
      return SizedBox(
        width: 52,
        height: 46,
        child: Stack(
          alignment: Alignment.center,
          children: [
            // Laurel leaves motif
            Positioned(
              left: 0,
              child: Icon(
                Icons.spa_rounded,
                size: 15,
                color: const Color(0xFFE9B968),
              ),
            ),
            Positioned(
              right: 0,
              child: Transform.flip(
                flipX: true,
                child: const Icon(
                  Icons.spa_rounded,
                  size: 15,
                  color: Color(0xFFE9B968),
                ),
              ),
            ),
            // Center badge
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: const LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xFFFFF0EC), Color(0xFFFFE0D6)],
                ),
                border: Border.all(color: const Color(0xFFFFAB91), width: 1.5),
                boxShadow: const [
                  BoxShadow(
                    color: Color(0x18FF7043),
                    blurRadius: 6,
                    offset: Offset(0, 2),
                  ),
                ],
              ),
              child: const Icon(
                Icons.emergency_rounded,
                size: 20,
                color: Color(0xFFE64A19),
              ),
            ),
          ],
        ),
      );
    }

    // 2. Alert Hero (Broadcast radio tower + light blue shield)
    if (achievement.id == 'alert_hero') {
      return Container(
        width: 42,
        height: 42,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          gradient: const LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0xFFEAF4FE), Color(0xFFD6E9FC)],
          ),
          border: Border.all(color: const Color(0xFF90CAF9), width: 1.5),
          boxShadow: const [
            BoxShadow(
              color: Color(0x142196F3),
              blurRadius: 6,
              offset: Offset(0, 2),
            ),
          ],
        ),
        child: const Icon(
          Icons.cell_tower_rounded,
          size: 22,
          color: Color(0xFF1E88E5),
        ),
      );
    }

    // 3. Community Helper (Shield + green groups)
    if (achievement.id == 'community_helper') {
      return Container(
        width: 42,
        height: 42,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          gradient: const LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0xFFEAF8EF), Color(0xFFD4F2DE)],
          ),
          border: Border.all(color: const Color(0xFFA5D6A7), width: 1.5),
          boxShadow: const [
            BoxShadow(
              color: Color(0x144CAF50),
              blurRadius: 6,
              offset: Offset(0, 2),
            ),
          ],
        ),
        child: const Icon(
          Icons.groups_rounded,
          size: 22,
          color: Color(0xFF388E3C),
        ),
      );
    }

    // 4. Awareness Champion (Locked slate shield + padlock)
    return Container(
      width: 42,
      height: 42,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        gradient: const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFFF1F5F9), Color(0xFFE2E8F0)],
        ),
        border: Border.all(color: const Color(0xFFCBD5E1), width: 1.5),
      ),
      child: const Icon(
        Icons.lock_rounded,
        size: 20,
        color: Color(0xFF94A3B8),
      ),
    );
  }
}

import 'package:flutter/material.dart';

import '../models/profile_models.dart';
import '../theme/profile_colors.dart';

/// Account & Safety settings list section.
class AccountSafetySection extends StatelessWidget {
  final List<AccountMenuItem> menuItems;
  final ValueChanged<AccountMenuItem> onItemTap;

  const AccountSafetySection({
    super.key,
    required this.menuItems,
    required this.onItemTap,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Account & Safety',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w700,
            color: ProfileColors.mainText,
          ),
        ),
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(
            color: ProfileColors.cardBackground,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: ProfileColors.divider),
            boxShadow: const [
              BoxShadow(
                color: Color(0x06000000),
                blurRadius: 10,
                offset: Offset(0, 4),
              ),
            ],
          ),
          child: ListView.separated(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            padding: const EdgeInsets.symmetric(vertical: 6),
            itemCount: menuItems.length,
            separatorBuilder: (_, index) => const Divider(
              height: 1,
              thickness: 1,
              indent: 64,
              color: ProfileColors.divider,
            ),
            itemBuilder: (context, index) {
              final item = menuItems[index];
              return _MenuItemTile(
                item: item,
                onTap: () => onItemTap(item),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _MenuItemTile extends StatelessWidget {
  final AccountMenuItem item;
  final VoidCallback onTap;

  const _MenuItemTile({
    required this.item,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final isDestructive = item.isDestructive;

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(
          children: [
            // Icon container
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: isDestructive
                    ? const Color(0xFFFEECEC)
                    : ProfileColors.softBlue,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(
                item.icon,
                size: 20,
                color: isDestructive
                    ? ProfileColors.emergencyRed
                    : ProfileColors.primaryBlue,
              ),
            ),
            const SizedBox(width: 14),

            // Text column
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.title,
                    style: TextStyle(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w600,
                      color: isDestructive
                          ? ProfileColors.emergencyRed
                          : ProfileColors.mainText,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    item.subtitle,
                    style: TextStyle(
                      fontSize: 12,
                      color: isDestructive
                          ? const Color(0xFFE57373)
                          : ProfileColors.secondaryText,
                    ),
                  ),
                ],
              ),
            ),

            // Chevron
            Icon(
              Icons.chevron_right_rounded,
              size: 20,
              color: isDestructive
                  ? const Color(0xFFE57373)
                  : const Color(0xFFB0BEC5),
            ),
          ],
        ),
      ),
    );
  }
}

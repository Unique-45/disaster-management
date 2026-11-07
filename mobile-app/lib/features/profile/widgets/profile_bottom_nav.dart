import 'package:flutter/material.dart';

import '../../../core/theme/app_tokens.dart';

/// Bottom navigation bar for the Profile feature that mirrors the app's standard navigation.
///
/// Preserves:
/// - Existing tab names: Home, Map, Alerts, Reports, Settings.
/// - Existing navigation routes: /, /map, /alerts, /my_reports, /settings.
/// - Existing icons and touch targets.
class ProfileBottomNav extends StatelessWidget {
  const ProfileBottomNav({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: Color(0xFFE3E8F1))),
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 64,
          child: Row(
            children: [
              _NavItem(
                icon: Icons.home_rounded,
                label: 'Home',
                isActive: false,
                onTap: () {
                  Navigator.of(context).pushNamedAndRemoveUntil('/', (route) => false);
                },
              ),
              _NavItem(
                icon: Icons.map_outlined,
                label: 'Map',
                isActive: false,
                onTap: () => Navigator.pushNamed(context, '/map'),
              ),
              _NavItem(
                icon: Icons.notifications_outlined,
                label: 'Alerts',
                isActive: false,
                onTap: () => Navigator.pushNamed(context, '/alerts'),
              ),
              _NavItem(
                icon: Icons.assignment_outlined,
                label: 'Reports',
                isActive: false,
                onTap: () => Navigator.pushNamed(context, '/my_reports'),
              ),
              _NavItem(
                icon: Icons.settings_outlined,
                label: 'Settings',
                isActive: false,
                onTap: () => Navigator.pushNamed(context, '/settings'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _NavItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool isActive;
  final VoidCallback onTap;

  const _NavItem({
    required this.icon,
    required this.label,
    this.isActive = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = isActive ? AppTokens.emergencyRed : AppTokens.textMuted;
    return Expanded(
      child: Semantics(
        button: true,
        label: label,
        selected: isActive,
        child: InkWell(
          onTap: onTap,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, color: color, size: 24),
              const SizedBox(height: 2),
              Text(label, style: AppTokens.navLabel(isActive: isActive)),
            ],
          ),
        ),
      ),
    );
  }
}

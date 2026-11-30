import 'package:flutter/material.dart';

import '../../../core/theme/app_tokens.dart';
import '../../../models/emergency.dart';
import 'status_chip.dart';

/// Compact row tile for a single nearby emergency in the "Near you" section.
///
/// Reads data from the existing [EmergencyReport] model — no fields added or
/// renamed. Distance is omitted because the model carries no distance field;
/// only time-ago is shown (spec: "omit distance if the model has none").
class NearbyIncidentTile extends StatelessWidget {
  final EmergencyReport incident;
  final VoidCallback onTap;

  const NearbyIncidentTile({
    super.key,
    required this.incident,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final (iconData, iconColor) = _typeIcon(incident.type);
    final timeAgo = _timeAgo(incident.createdAt);

    return Semantics(
      button: true,
      label:
          '${incident.type.label} reported $timeAgo. '
          'Status: ${incident.verificationStatus.label}',
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppTokens.radiusTile),
        child: Container(
          margin: const EdgeInsets.only(bottom: AppTokens.gapS),
          padding: const EdgeInsets.all(AppTokens.gapM),
          decoration: BoxDecoration(
            color: AppTokens.card,
            borderRadius: BorderRadius.circular(AppTokens.radiusTile),
            border: Border.all(color: AppTokens.cardBorder),
          ),
          child: Row(
            children: [
              // Type icon tile
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: iconColor.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(iconData, color: iconColor, size: 22),
              ),
              const SizedBox(width: AppTokens.gapM),

              // Text block
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      incident.type.label,
                      style: AppTokens.bodyBold(),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 2),
                    Text(timeAgo, style: AppTokens.bodyMuted()),
                  ],
                ),
              ),

              // Honest verification status chip
              StatusChip(status: incident.verificationStatus),
            ],
          ),
        ),
      ),
    );
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  static (IconData, Color) _typeIcon(EmergencyType type) => switch (type) {
    EmergencyType.flood => (Icons.water_damage, AppTokens.infoBlueDark),
    EmergencyType.fire => (
      Icons.local_fire_department,
      const Color(0xFFE65100),
    ),
    EmergencyType.earthquake => (Icons.crisis_alert, AppTokens.redDark),
    EmergencyType.buildingCollapse => (
      Icons.domain_disabled,
      const Color(0xFF5D4037),
    ),
    EmergencyType.roadBlockage => (Icons.block, AppTokens.amberDark),
    EmergencyType.severeWeather => (
      Icons.thunderstorm,
      const Color(0xFF4527A0),
    ),
    EmergencyType.other => (Icons.warning_amber, AppTokens.textMuted),
  };

  static String _timeAgo(DateTime dt) {
    final diff = DateTime.now().difference(dt);
    if (diff.inMinutes < 1) return 'just now';
    if (diff.inMinutes < 60) return '${diff.inMinutes} min ago';
    if (diff.inHours < 24) return '${diff.inHours} hr ago';
    return '${diff.inDays}d ago';
  }
}

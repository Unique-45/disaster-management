import 'package:flutter/material.dart';

import '../../../core/theme/app_tokens.dart';
import '../../../models/app_alert.dart';
import '../../../models/emergency.dart';

/// Prominent risk card showing the single top active alert.
///
/// All data is read directly from [AppAlert] — no new model fields introduced.
/// Honest labels (source name, freshness time, severity) are preserved.
class RiskCard extends StatelessWidget {
  final AppAlert alert;

  /// Called when the user taps the "Steps" button — typically opens the
  /// existing alerts list screen.
  final VoidCallback onStepsTap;

  const RiskCard({super.key, required this.alert, required this.onStepsTap});

  @override
  Widget build(BuildContext context) {
    final capsLabel = _capsLabel(alert);
    final savedLabel = _savedTimeAgo(alert.receivedAt);
    final sourceShort = _shortSource(alert.sourceName);

    return Container(
      padding: const EdgeInsets.all(AppTokens.gapL),
      decoration: BoxDecoration(
        color: AppTokens.card,
        borderRadius: BorderRadius.circular(AppTokens.radiusCard),
        border: Border.all(color: AppTokens.redSoft, width: 1.5),
        boxShadow: [
          BoxShadow(
            color: AppTokens.emergencyRed.withValues(alpha: 0.08),
            blurRadius: 14,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Row(
        children: [
          // Icon tile
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              color: AppTokens.redSoft,
              borderRadius: BorderRadius.circular(AppTokens.radiusIconBg),
            ),
            child: Icon(
              _alertIcon(alert),
              color: AppTokens.emergencyRed,
              size: 26,
            ),
          ),
          const SizedBox(width: AppTokens.gapM),

          // Text block
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(capsLabel, style: AppTokens.labelCaps()),
                const SizedBox(height: AppTokens.gapXS),
                Text(
                  alert.title,
                  style: AppTokens.bodyBold(),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: AppTokens.gapXS),
                Text(
                  '$sourceShort · $savedLabel',
                  style: AppTokens.bodyMuted(),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
          const SizedBox(width: AppTokens.gapS),

          // Steps button
          Semantics(
            button: true,
            label: 'View alert steps',
            child: ElevatedButton(
              onPressed: onStepsTap,
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTokens.textInk,
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                minimumSize: const Size(60, 44),
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                elevation: 0,
              ),
              child: Text(
                'Steps',
                style: AppTokens.tileLabel().copyWith(
                  color: Colors.white,
                  fontSize: 13,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  static IconData _alertIcon(AppAlert alert) {
    if (alert.sourceType == AlertSourceType.peerBluetooth) {
      return Icons.bluetooth;
    }
    return switch (alert.severity) {
      Severity.critical || Severity.high => Icons.water_drop,
      Severity.moderate => Icons.thunderstorm,
      _ => Icons.warning_amber,
    };
  }

  /// Builds the all-caps risk-type label from existing model fields.
  static String _capsLabel(AppAlert alert) {
    final sev = alert.severity.label.toUpperCase();
    return switch (alert.sourceType) {
      AlertSourceType.officialMeteorological => 'WEATHER ALERT · $sev',
      AlertSourceType.peerBluetooth => 'NEARBY DEVICE ALERT · $sev',
      AlertSourceType.demo => 'SIMULATED DATA · $sev',
      AlertSourceType.unverifiedExternal => 'UNVERIFIED WEATHER ALERT · $sev',
      AlertSourceType.citizenReport => 'COMMUNITY ALERT · $sev',
    };
  }

  /// Extracts a short source name.
  /// If the source contains an acronym in parentheses (e.g. "(IMD)"), use it.
  /// Otherwise truncate to 20 chars.
  static String _shortSource(String? sourceName) {
    if (sourceName == null) return 'Source unknown';
    final match = RegExp(r'\(([A-Z]{2,})\)').firstMatch(sourceName);
    if (match != null) return match.group(1)!;
    return sourceName.length > 20
        ? '${sourceName.substring(0, 20)}…'
        : sourceName;
  }

  static String _savedTimeAgo(DateTime dt) {
    final diff = DateTime.now().difference(dt);
    if (diff.inMinutes < 1) return 'just now';
    if (diff.inMinutes < 60) return 'saved ${diff.inMinutes} min ago';
    if (diff.inHours < 24) return 'saved ${diff.inHours} hr ago';
    return 'saved ${diff.inDays}d ago';
  }
}

import 'package:flutter/material.dart';

/// Single source of truth for all visual design tokens used in the
/// Concept-A "Calm Guardian" home redesign.
///
/// Change values here to restyle the entire home dashboard without
/// touching individual widget files.
class AppTokens {
  AppTokens._();

  // ── Colours ────────────────────────────────────────────────────────────────
  static const Color background = Color(0xFFF3F6FA);
  static const Color card = Color(0xFFFFFFFF);
  static const Color cardBorder = Color(0xFFE3E8F1);

  static const Color textInk = Color(0xFF0F1B33);
  static const Color textMuted = Color(0xFF55627A);

  static const Color emergencyRed = Color(0xFFD62F2F);
  static const Color redDark = Color(0xFFB42323);
  static const Color redSoft = Color(0xFFFDE8E8);

  static const Color successGreen = Color(0xFF17663A);
  static const Color greenSoft = Color(0xFFE6F6EC);

  static const Color amberDark = Color(0xFF8A4B00);
  static const Color amberSoft = Color(0xFFFFF4E0);

  static const Color infoBlueDark = Color(0xFF1E40AF);
  static const Color infoBlueSoft = Color(0xFFE4EEFF);

  // Quick-action accent colours
  static const Color accentBlue = Color(0xFF1565C0);
  static const Color accentGreen = Color(0xFF2E7D32);
  static const Color accentPurple = Color(0xFF6A1B9A);
  static const Color accentAmber = Color(0xFFF57F17);
  static const Color accentTeal = Color(0xFF00695C);
  static const Color accentRed = Color(0xFFC62828);

  // ── Radii ──────────────────────────────────────────────────────────────────
  static const double radiusCard = 20.0;
  static const double radiusPill = 999.0;
  static const double radiusTile = 16.0;
  static const double radiusIconBg = 12.0;

  // ── Spacing ────────────────────────────────────────────────────────────────
  static const double pagePadding = 20.0;
  static const double gapXS = 4.0;
  static const double gapS = 8.0;
  static const double gapM = 12.0;
  static const double gapL = 16.0;
  static const double gapXL = 24.0;

  // ── Typography ────────────────────────

  static TextStyle appTitle() => const TextStyle(
    fontSize: 22,
    fontWeight: FontWeight.w800,
    color: textInk,
    height: 1.2,
  );

  static TextStyle appSubtitle() => const TextStyle(
    fontSize: 12,
    fontWeight: FontWeight.w500,
    color: textMuted,
  );

  static TextStyle sectionTitle() => const TextStyle(
    fontSize: 20,
    fontWeight: FontWeight.w700,
    color: textInk,
  );

  static TextStyle bodyBold({Color color = textInk}) =>
      TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: color);

  static TextStyle bodyMuted() => const TextStyle(
    fontSize: 12,
    fontWeight: FontWeight.w500,
    color: textMuted,
  );

  static TextStyle labelCaps({Color color = redDark}) => TextStyle(
    fontSize: 11,
    fontWeight: FontWeight.w700,
    color: color,
    letterSpacing: 0.8,
  );

  static TextStyle sosBig() => const TextStyle(
    fontSize: 38,
    fontWeight: FontWeight.w800,
    color: Colors.white,
  );

  static TextStyle sosSub() => const TextStyle(
    fontSize: 13,
    fontWeight: FontWeight.w500,
    color: Colors.white,
  );

  static TextStyle tileLabel() => const TextStyle(
    fontSize: 13,
    fontWeight: FontWeight.w700,
    color: textInk,
  );

  static TextStyle pillLabel({Color color = textInk}) =>
      TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: color);

  static TextStyle chipLabel({required Color color}) =>
      TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: color);

  static TextStyle footerText() => const TextStyle(
    fontSize: 11,
    fontWeight: FontWeight.w400,
    color: textMuted,
    height: 1.4,
  );

  static TextStyle navLabel({required bool isActive}) => TextStyle(
    fontSize: 11,
    fontWeight: isActive ? FontWeight.w700 : FontWeight.w500,
    color: isActive ? emergencyRed : textMuted,
  );
}

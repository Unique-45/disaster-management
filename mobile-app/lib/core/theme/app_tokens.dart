import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Single source of truth for all visual design tokens used in the
/// Concept-A "Calm Guardian" home redesign.
///
/// Change values here to restyle the entire home dashboard without
/// touching individual widget files.
class AppTokens {
  AppTokens._();

  // ── Colours ────────────────────────────────────────────────────────────────
  static const Color background = Color(0xFFF4F6FA);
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

  // ── Typography (Plus Jakarta Sans via google_fonts) ────────────────────────

  static TextStyle appTitle() => GoogleFonts.plusJakartaSans(
    fontSize: 22,
    fontWeight: FontWeight.w800,
    color: textInk,
    height: 1.2,
  );

  static TextStyle appSubtitle() => GoogleFonts.plusJakartaSans(
    fontSize: 12,
    fontWeight: FontWeight.w500,
    color: textMuted,
  );

  static TextStyle sectionTitle() => GoogleFonts.plusJakartaSans(
    fontSize: 18,
    fontWeight: FontWeight.w700,
    color: textInk,
  );

  static TextStyle bodyBold({Color color = textInk}) =>
      GoogleFonts.plusJakartaSans(
        fontSize: 15,
        fontWeight: FontWeight.w700,
        color: color,
      );

  static TextStyle bodyMuted() => GoogleFonts.plusJakartaSans(
    fontSize: 12,
    fontWeight: FontWeight.w500,
    color: textMuted,
  );

  static TextStyle labelCaps({Color color = redDark}) =>
      GoogleFonts.plusJakartaSans(
        fontSize: 11,
        fontWeight: FontWeight.w700,
        color: color,
        letterSpacing: 0.8,
      );

  static TextStyle sosBig() => GoogleFonts.plusJakartaSans(
    fontSize: 38,
    fontWeight: FontWeight.w800,
    color: Colors.white,
  );

  static TextStyle sosSub() => GoogleFonts.plusJakartaSans(
    fontSize: 13,
    fontWeight: FontWeight.w500,
    color: Colors.white,
  );

  static TextStyle tileLabel() => GoogleFonts.plusJakartaSans(
    fontSize: 13,
    fontWeight: FontWeight.w700,
    color: textInk,
  );

  static TextStyle pillLabel({Color color = textInk}) =>
      GoogleFonts.plusJakartaSans(
        fontSize: 13,
        fontWeight: FontWeight.w600,
        color: color,
      );

  static TextStyle chipLabel({required Color color}) =>
      GoogleFonts.plusJakartaSans(
        fontSize: 12,
        fontWeight: FontWeight.w600,
        color: color,
      );

  static TextStyle footerText() => GoogleFonts.plusJakartaSans(
    fontSize: 11,
    fontWeight: FontWeight.w400,
    color: textMuted,
    height: 1.4,
  );

  static TextStyle navLabel({required bool isActive}) =>
      GoogleFonts.plusJakartaSans(
        fontSize: 11,
        fontWeight: isActive ? FontWeight.w700 : FontWeight.w500,
        color: isActive ? emergencyRed : textMuted,
      );
}

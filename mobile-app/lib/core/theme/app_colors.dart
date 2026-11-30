import 'package:flutter/material.dart';

/// Coherent, high-contrast, calm color palette designed for high-stress disaster response.
/// Does not rely solely on color to convey severity (uses text labels and icons alongside).
class AppColors {
  AppColors._();

  // Primary brand & emergency actions
  static const Color primary = Color(
    0xFFC62828,
  ); // Calm deep red for emergency actions
  static const Color primaryDark = Color(0xFF8E0000);
  static const Color primaryLight = Color(0xFFFF5F52);

  // Backgrounds & Surfaces
  static const Color background = Color(0xFFF3F6FA);
  static const Color surface = Colors.white;
  static const Color surfaceVariant = Color(0xFFECEFF1);

  // Text
  static const Color textPrimary = Color(0xFF1A1C1E);
  static const Color textSecondary = Color(0xFF5A6065);
  static const Color textMuted = Color(0xFF8A9197);

  // Severity colors (WCAG compliant contrast against white/surface)
  static const Color severityLow = Color(0xFF2E7D32); // Deep Green
  static const Color severityModerate = Color(0xFFE65100); // Deep Amber/Orange
  static const Color severityHigh = Color(0xFFD84315); // Rust Orange/Red
  static const Color severityCritical = Color(0xFFB71C1C); // Strong Deep Red
  static const Color severityUnknown = Color(0xFF546E7A); // Slate Blue/Grey

  // Connectivity & Sync States
  static const Color online = Color(0xFF2E7D32);
  static const Color offline = Color(0xFFC62828);
  static const Color syncPending = Color(0xFFE65100);
  static const Color syncAcknowledged = Color(0xFF1565C0);

  // Freshness
  static const Color freshnessCurrent = Color(0xFF1B5E20);
  static const Color freshnessCached = Color(0xFFE65100);
  static const Color freshnessStale = Color(0xFFC62828);
  static const Color freshnessExpired = Color(0xFF455A64);

  // Borders & Dividers
  static const Color border = Color(0xFFCFD8DC);
  static const Color borderLight = Color(0xFFECEFF1);
}

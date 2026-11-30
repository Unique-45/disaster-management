import 'package:flutter/material.dart';

/// Design system color palette for the Profile feature.
///
/// Strictly adheres to the visual design specifications:
/// - Clean light-blue and white healthcare-inspired theme.
/// - Minimalist aesthetic with subtle shadows and rounded cards.
class ProfileColors {
  const ProfileColors._();

  /// Main screen background (#F3F6FA)
  static const Color mainBackground = Color(0xFFF3F6FA);

  /// Card surface background (#FFFFFF)
  static const Color cardBackground = Color(0xFFFFFFFF);

  /// Primary action & brand blue (#426A9B)
  static const Color primaryBlue = Color(0xFF426A9B);

  /// Light blue tint for containers & badges (#E5EDF7)
  static const Color lightBlue = Color(0xFFE5EDF7);

  /// Soft blue highlight for pills & secondary buttons (#EDF3F9)
  static const Color softBlue = Color(0xFFEDF3F9);

  /// Gold accent for rewards & achievement highlights (#E9B968)
  static const Color goldAccent = Color(0xFFE9B968);

  /// Main text & high-contrast titles (#293747)
  static const Color mainText = Color(0xFF293747);

  /// Secondary text, labels & captions (#8491A0)
  static const Color secondaryText = Color(0xFF8491A0);

  /// Borders, dividers & subtle outlines (#E9EEF4)
  static const Color divider = Color(0xFFE9EEF4);

  /// Success state & verified badges (#4D9B78)
  static const Color success = Color(0xFF4D9B78);

  /// Emergency red reserved for urgent actions/warnings (#D85C5C)
  static const Color emergencyRed = Color(0xFFD85C5C);
}

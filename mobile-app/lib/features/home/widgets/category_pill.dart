import 'package:flutter/material.dart';

import '../../../core/theme/app_tokens.dart';

/// Outlined pill chip for quick-launch emergency categories (Flood / Fire /
/// Quake / Road).
///
/// All chips open the existing `/report_emergency` route unchanged (Option A —
/// no preselection argument, no changes to the report screen).
class CategoryPill extends StatelessWidget {
  final String label;
  final VoidCallback onTap;

  const CategoryPill({super.key, required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: 'Report $label emergency',
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppTokens.radiusPill),
        child: Container(
          constraints: const BoxConstraints(minHeight: 44),
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
          decoration: BoxDecoration(
            color: AppTokens.card,
            borderRadius: BorderRadius.circular(AppTokens.radiusPill),
            border: Border.all(color: AppTokens.cardBorder),
          ),
          child: Text(label, style: AppTokens.pillLabel()),
        ),
      ),
    );
  }
}

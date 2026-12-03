import 'package:flutter/material.dart';

import '../../../core/theme/app_tokens.dart';

class SosButton extends StatelessWidget {
  final VoidCallback? onTap;
  final String caption;
  final bool compact;

  const SosButton({
    super.key,
    required this.onTap,
    required this.caption,
    this.compact = false,
  });

  @override
  Widget build(BuildContext context) {
    if (compact) {
      return FilledButton(
        style: FilledButton.styleFrom(backgroundColor: AppTokens.emergencyRed),
        onPressed: onTap,
        child: Text(caption),
      );
    }
    return Semantics(
      button: true,
      label: 'SOS. $caption',
      child: InkWell(
        onTap: onTap,
        customBorder: const CircleBorder(),
        child: SizedBox(
          width: 210,
          height: 210,
          child: Stack(
            alignment: Alignment.center,
            children: [
              // Outer ring – 10 % opacity
              _Circle(
                size: 210,
                color: AppTokens.emergencyRed.withValues(alpha: 0.10),
              ),
              // Middle ring – 18 % opacity
              _Circle(
                size: 170,
                color: AppTokens.emergencyRed.withValues(alpha: 0.18),
              ),
              // Inner solid circle with shadow
              Container(
                width: 132,
                height: 132,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppTokens.emergencyRed,
                  boxShadow: [
                    BoxShadow(
                      color: AppTokens.emergencyRed.withValues(alpha: 0.35),
                      blurRadius: 24,
                      spreadRadius: 2,
                    ),
                  ],
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text('SOS', style: AppTokens.sosBig()),
                    const SizedBox(height: 2),
                    Text(caption, style: AppTokens.sosSub()),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Circle extends StatelessWidget {
  final double size;
  final Color color;

  const _Circle({required this.size, required this.color});

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(shape: BoxShape.circle, color: color),
  );
}

import 'package:flutter/material.dart';

import '../../../core/theme/app_tokens.dart';

/// Three concentric circles forming the SOS tap target.
///
/// Single tap: Opens detailed emergency reporting form.
/// Double tap: Triggers instant Quick SOS distress submission.
///
/// Never claims help is dispatched — caption is set honestly by the parent.
class SosButton extends StatelessWidget {
  final VoidCallback onTap;
  final VoidCallback? onDoubleTap;

  const SosButton({super.key, required this.onTap, this.onDoubleTap});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: 'SOS — tap once for detailed report, double tap for quick SOS',
      child: GestureDetector(
        onTap: onTap,
        onDoubleTap: onDoubleTap,
        behavior: HitTestBehavior.opaque,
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
                    Text('Tap to report', style: AppTokens.sosSub()),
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

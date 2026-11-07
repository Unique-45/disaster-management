import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../../core/constants/app_constants.dart';
import '../../core/theme/app_tokens.dart';
import '../../models/sync_state.dart';
import 'home_controller.dart';
import 'widgets/category_pill.dart';
import 'widgets/connectivity_pill.dart';
import 'widgets/nearby_incident_tile.dart';
import 'widgets/quick_action_tile.dart';
import 'widgets/risk_card.dart';
import 'widgets/sos_button.dart';

/// Home dashboard — Concept A "Calm Guardian" redesign.
///
/// VISUAL LAYER ONLY. All business logic, state management, repositories,
/// models and routes are unchanged. The screen reads exactly the same data
/// from [HomeController] as the previous implementation.
///
/// Wired to placeholder SnackBar:  Shelters · Safety guide · Helplines
/// (no existing routes; user informed with "coming soon" message).
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  // ── Coming-soon placeholder ─────────────────────────────────────────────
  static void _comingSoon(BuildContext context, String feature) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('$feature — coming soon'),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        duration: const Duration(seconds: 2),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<HomeController>();

    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          color: AppTokens.background,
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            stops: [0.0, 0.18, 0.45, 1.0],
            colors: [
              Color(0xFFD6E7F8), // Soft sky-blue wash at the top matching profile
              Color(0xFFE8F1FA),
              Color(0xFFF2F5F9),
              Color(0xFFF3F6FA),
            ],
          ),
        ),
        child: SafeArea(
          child: RefreshIndicator(
            color: AppTokens.emergencyRed,
            onRefresh: controller.loadDashboard,
            child: SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.symmetric(
                horizontal: AppTokens.pagePadding,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const SizedBox(height: 16),

                  // 1. Header
                  _HomeHeader(controller: controller),
                  const SizedBox(height: 16),

                  // 2. Risk card (top alert only)
                  _RiskCardSection(controller: controller),
                  const SizedBox(height: 24),

                  // 3. SOS block + category pills
                  _SosSection(),
                  const SizedBox(height: 24),

                  // 4. Quick-actions 3×2 grid
                  _QuickActionsSection(),
                  const SizedBox(height: 24),

                  // 5. Near you (max 3 incidents)
                  _NearYouSection(controller: controller),
                  const SizedBox(height: 16),

                  // 6. Footer disclaimer
                  _FooterDisclaimer(),
                  const SizedBox(height: 20),
                ],
              ),
            ),
          ),
        ),
      ),
      bottomNavigationBar: _HomeBottomNav(),
    );
  }
}

// ── 1. Header ────────────────────────────────────────────────────────────────

class _HomeHeader extends StatelessWidget {
  final HomeController controller;
  const _HomeHeader({required this.controller});

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        // Left: app title
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Stay safe', style: AppTokens.appSubtitle()),
              Text('ResQ-Safe', style: AppTokens.appTitle()),
            ],
          ),
        ),

        // Connectivity pill (existing state)
        ConnectivityPill(
          connectivity: controller.connectivity,
          pendingSyncCount: controller.pendingSyncCount,
        ),

        const SizedBox(width: AppTokens.gapS),

        // Profile button in top right header (44×44 touch target)
        Semantics(
          button: true,
          label: 'User profile',
          child: InkWell(
            onTap: () => Navigator.pushNamed(context, '/profile'),
            borderRadius: BorderRadius.circular(12),
            child: Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: const Color(0xFFECEFF1),
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Icon(
                Icons.person_outline,
                color: AppTokens.textInk,
                size: 22,
              ),
            ),
          ),
        ),
      ],
    );
  }
}

// ── 2. Risk card ─────────────────────────────────────────────────────────────

class _RiskCardSection extends StatelessWidget {
  final HomeController controller;
  const _RiskCardSection({required this.controller});

  @override
  Widget build(BuildContext context) {
    if (controller.isLoading && controller.activeAlerts.isEmpty) {
      return const SizedBox(
        height: 84,
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (controller.activeAlerts.isEmpty) {
      // Empty state — no active alerts
      return Container(
        padding: const EdgeInsets.all(AppTokens.gapL),
        decoration: BoxDecoration(
          color: AppTokens.greenSoft,
          borderRadius: BorderRadius.circular(AppTokens.radiusCard),
          border: Border.all(
            color: AppTokens.successGreen.withValues(alpha: 0.3),
          ),
        ),
        child: Row(
          children: [
            const Icon(
              Icons.check_circle_outline,
              color: AppTokens.successGreen,
              size: 28,
            ),
            const SizedBox(width: AppTokens.gapM),
            Expanded(
              child: Text(
                'No active weather or disaster alerts in your area.',
                style: AppTokens.bodyBold(color: AppTokens.successGreen),
              ),
            ),
          ],
        ),
      );
    }

    return RiskCard(
      alert: controller.activeAlerts.first,
      onStepsTap: () => Navigator.pushNamed(context, '/alerts'),
    );
  }
}

// ── 3. SOS block ─────────────────────────────────────────────────────────────

class _SosSection extends StatelessWidget {
  const _SosSection();

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<HomeController>();

    return Column(
      children: [
        // Concentric-circle SOS button:
        // Single tap: Detailed emergency reporting form
        // Double tap: Quick instant emergency report submission
        Center(
          child: SosButton(
            onTap: () => Navigator.pushNamed(context, '/report_emergency'),
            onDoubleTap: () async {
              final messenger = ScaffoldMessenger.of(context);
              final nav = Navigator.of(context);
              final report = await controller.triggerQuickSos();
              final msg = controller.quickSosMessage;
              if (msg != null) {
                final isAck = report?.syncState == SyncState.serverAcknowledged;
                messenger.hideCurrentSnackBar();
                messenger.showSnackBar(
                  SnackBar(
                    content: Row(
                      children: [
                        Icon(
                          isAck ? Icons.cloud_done : Icons.save,
                          color: Colors.white,
                          size: 20,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            msg,
                            style: const TextStyle(fontSize: 12),
                          ),
                        ),
                      ],
                    ),
                    backgroundColor: isAck
                        ? const Color(0xFF1B5E20)
                        : const Color(0xFFE65100),
                    behavior: SnackBarBehavior.floating,
                    duration: const Duration(seconds: 3),
                    action: SnackBarAction(
                      label: 'MY REPORTS',
                      textColor: Colors.white,
                      onPressed: () => nav.pushNamed('/my_reports'),
                    ),
                  ),
                );
                // Ensure banner disappears automatically after 3.5 seconds
                Future.delayed(const Duration(milliseconds: 3500), () {
                  messenger.hideCurrentSnackBar();
                });
              }
            },
          ),
        ),
        const SizedBox(height: 12),

        // Honest offline caption
        Text(
          'Works offline. Saved reports send when you reconnect.',
          style: AppTokens.bodyMuted(),
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 16),

        // Category pills — all open the same report flow (Option A)
        Wrap(
          spacing: 8,
          runSpacing: 8,
          alignment: WrapAlignment.center,
          children: [
            for (final label in ['Flood', 'Fire', 'Quake', 'Road'])
              CategoryPill(
                label: label,
                onTap: () => Navigator.pushNamed(context, '/report_emergency'),
              ),
          ],
        ),
      ],
    );
  }
}

// ── 4. Quick-actions 3×2 grid ────────────────────────────────────────────────

class _QuickActionsSection extends StatelessWidget {
  const _QuickActionsSection();

  @override
  Widget build(BuildContext context) {
    final specs = [
      _TileSpec(
        icon: Icons.map_outlined,
        label: 'Hazard map',
        color: AppTokens.accentBlue,
        onTap: () => Navigator.pushNamed(context, '/map'),
      ),
      _TileSpec(
        icon: Icons.assignment_outlined,
        label: 'My reports',
        color: AppTokens.accentGreen,
        onTap: () => Navigator.pushNamed(context, '/my_reports'),
      ),
      _TileSpec(
        icon: Icons.volunteer_activism_outlined,
        label: 'Get help',
        color: AppTokens.accentPurple,
        onTap: () => Navigator.pushNamed(context, '/assistance'),
      ),
      _TileSpec(
        icon: Icons.home_outlined,
        label: 'Shelters',
        color: AppTokens.accentAmber,
        // No existing route → coming soon
        onTap: () => HomeScreen._comingSoon(context, 'Shelters'),
      ),
      _TileSpec(
        icon: Icons.description_outlined,
        label: 'Safety guide',
        color: AppTokens.accentTeal,
        // No existing route → coming soon
        onTap: () => HomeScreen._comingSoon(context, 'Safety guide'),
      ),
      _TileSpec(
        icon: Icons.phone_outlined,
        label: 'Helplines',
        color: AppTokens.accentRed,
        // No existing route → coming soon
        onTap: () => HomeScreen._comingSoon(context, 'Helplines'),
      ),
    ];

    return GridView.count(
      crossAxisCount: 3,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      crossAxisSpacing: AppTokens.gapM,
      mainAxisSpacing: AppTokens.gapM,
      childAspectRatio: 0.95,
      children: specs
          .map(
            (s) => QuickActionTile(
              icon: s.icon,
              label: s.label,
              iconColor: s.color,
              onTap: s.onTap,
            ),
          )
          .toList(),
    );
  }
}

// ── 5. Near you ──────────────────────────────────────────────────────────────

class _NearYouSection extends StatelessWidget {
  final HomeController controller;
  const _NearYouSection({required this.controller});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        // Section header
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text('Near you', style: AppTokens.sectionTitle()),
            TextButton(
              onPressed: () =>
                  Navigator.pushNamed(context, '/nearby_incidents'),
              style: TextButton.styleFrom(
                foregroundColor: AppTokens.emergencyRed,
                padding: EdgeInsets.zero,
                minimumSize: const Size(44, 44),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              child: Text(
                'See all',
                style: GoogleFonts.plusJakartaSans(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppTokens.emergencyRed,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: AppTokens.gapS),

        // Loading
        if (controller.isLoading && controller.recentIncidents.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 24),
            child: Center(child: CircularProgressIndicator()),
          )
        // Empty state
        else if (controller.recentIncidents.isEmpty)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(AppTokens.gapL),
            decoration: BoxDecoration(
              color: AppTokens.card,
              borderRadius: BorderRadius.circular(AppTokens.radiusTile),
              border: Border.all(color: AppTokens.cardBorder),
            ),
            child: Text(
              'No incidents reported nearby right now.',
              style: AppTokens.bodyMuted(),
              textAlign: TextAlign.center,
            ),
          )
        // Up to 3 incident tiles
        else
          ...controller.recentIncidents
              .take(3)
              .map(
                (incident) => NearbyIncidentTile(
                  incident: incident,
                  onTap: () => Navigator.pushNamed(
                    context,
                    '/incident_details',
                    arguments: incident.incidentId ?? incident.clientReportId,
                  ),
                ),
              ),
      ],
    );
  }
}

// ── 6. Footer disclaimer ─────────────────────────────────────────────────────

class _FooterDisclaimer extends StatelessWidget {
  const _FooterDisclaimer();

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Icon(Icons.info_outline, size: 14, color: AppTokens.textMuted),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            AppConstants.emergencyServicesNotice,
            style: AppTokens.footerText(),
          ),
        ),
      ],
    );
  }
}

// ── 7. Bottom navigation bar ─────────────────────────────────────────────────

class _HomeBottomNav extends StatelessWidget {
  const _HomeBottomNav();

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
                isActive: true,
                onTap: () {}, // already on Home
              ),
              _NavItem(
                icon: Icons.map_outlined,
                label: 'Map',
                onTap: () => Navigator.pushNamed(context, '/map'),
              ),
              _NavItem(
                icon: Icons.notifications_outlined,
                label: 'Alerts',
                onTap: () => Navigator.pushNamed(context, '/alerts'),
              ),
              _NavItem(
                icon: Icons.assignment_outlined,
                label: 'Reports',
                onTap: () => Navigator.pushNamed(context, '/my_reports'),
              ),
              _NavItem(
                icon: Icons.settings_outlined,
                label: 'Settings',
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

// ── Internal helpers ──────────────────────────────────────────────────────────

class _TileSpec {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;
  const _TileSpec({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });
}

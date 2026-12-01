import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../../core/constants/app_constants.dart';
import '../../core/theme/app_tokens.dart';
import '../../data/remote/api_client.dart';
import '../../models/location_snapshot.dart';
import '../../models/sync_state.dart';
import 'home_controller.dart';
import 'widgets/connectivity_pill.dart';
import 'widgets/nearby_incident_tile.dart';
import 'widgets/quick_action_tile.dart';
import 'widgets/risk_card.dart';
import 'widgets/sos_button.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<HomeController>();

    final live = context.read<ApiClient?>() != null;
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          color: AppTokens.background,
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            stops: [0.0, 0.18, 0.45, 1.0],
            colors: [
              Color(
                0xFFD6E7F8,
              ), // Soft sky-blue wash at the top matching profile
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
                  if (live && const bool.fromEnvironment('RESQ_LOCAL_DEMO'))
                    Wrap(children: [
                      if (const bool.fromEnvironment('RESQ_GROUND_REPORTS'))
                        TextButton.icon(
                          icon: const Icon(Icons.add_a_photo_outlined),
                          label: const Text('Ground reports'),
                          onPressed: () => Navigator.pushNamed(context, '/ground_reports'),
                        ),
                      TextButton.icon(
                        icon: const Icon(Icons.notifications_active_outlined),
                        label: const Text('Nearby emergency inbox'),
                        onPressed: () => Navigator.pushNamed(context, '/nearby_inbox'),
                      ),
                    ]),
                  _NearYouSection(controller: controller, ownReports: live),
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
      final unavailable = controller.alertError != null;
      final color = unavailable ? AppTokens.textInk : AppTokens.successGreen;
      return Container(
        padding: const EdgeInsets.all(AppTokens.gapL),
        decoration: BoxDecoration(
          color: unavailable ? AppTokens.card : AppTokens.greenSoft,
          borderRadius: BorderRadius.circular(AppTokens.radiusCard),
          border: Border.all(
            color: color.withValues(alpha: 0.3),
          ),
        ),
        child: Row(
          children: [
            Icon(
              unavailable ? Icons.cloud_off_outlined : Icons.info_outline,
              color: color,
              size: 28,
            ),
            const SizedBox(width: AppTokens.gapM),
            Expanded(
              child: Text(
                controller.alertError ?? 'The alert feed has no current alerts.',
                style: AppTokens.bodyBold(color: color),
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

class _SosSection extends StatefulWidget {
  const _SosSection();
  @override
  State<_SosSection> createState() => _SosSectionState();
}

class _SosSectionState extends State<_SosSection> {
  Timer? timer;
  DateTime? armedAt;
  LocationSnapshot? preparedLocation;
  int seconds = 0;

  void cancel() {
    timer?.cancel();
    setState(() {
      armedAt = null;
      preparedLocation = null;
      seconds = 0;
    });
  }

  Future<void> handleSosTap(HomeController controller) async {
    if (controller.isSubmittingQuickSos) return;
    final now = DateTime.now();
    final firstTap = armedAt;
    if (firstTap == null) {
      setState(() {
        armedAt = now;
        seconds = 5;
      });
      controller.prepareQuickSosLocation().then((location) {
        if (mounted && armedAt == now) preparedLocation = location;
      });
      timer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (seconds <= 1) {
          cancel();
        } else {
          setState(() => seconds--);
        }
      });
      return;
    }
    final location = preparedLocation;
    cancel();
    if (now.difference(firstTap) >= const Duration(seconds: 5)) return;
    final report = await controller.triggerQuickSos(
      preparedLocation: location,
      armedAt: firstTap,
    );
    if (!mounted || controller.quickSosMessage == null) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: [
            Icon(switch (report?.syncState) {
              SyncState.serverAcknowledged => Icons.cloud_done_outlined,
              SyncState.pending ||
              SyncState.retryRequired => Icons.save_outlined,
              _ => Icons.error_outline,
            }, color: Colors.white),
            const SizedBox(width: 10),
            Expanded(child: Text(controller.quickSosMessage!)),
          ],
        ),
        duration: const Duration(seconds: 3),
        persist: false,
        backgroundColor: report?.syncState == SyncState.serverAcknowledged
            ? const Color(0xFF1B5E20)
            : const Color(0xFF9A3412),
        action: SnackBarAction(
          label: 'MY REPORTS',
          onPressed: () => Navigator.pushNamed(context, '/my_reports'),
        ),
      ),
    );
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<HomeController>();
    final armed = armedAt != null;
    return Center(
      child: Column(
        children: [
          SosButton(
            onTap: controller.isSubmittingQuickSos
                ? null
                : () => handleSosTap(controller),
            caption: controller.isSubmittingQuickSos
                ? 'Submitting…'
                : armed
                ? 'Tap to confirm'
                : 'Arm Quick SOS',
          ),
          if (armed) ...[
            Semantics(
              liveRegion: true,
              child: Text('Confirm within $seconds seconds'),
            ),
            TextButton(onPressed: cancel, child: const Text('Cancel SOS')),
          ],
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: () {
              if (armed) cancel();
              Navigator.pushNamed(context, '/report_emergency');
            },
            icon: const Icon(Icons.edit_outlined),
            label: const Text('Write a detailed report'),
          ),
          const SizedBox(height: 6),
          const Text('Check My Reports for delivery status.'),
        ],
      ),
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
        icon: Icons.workspace_premium_outlined,
        label: 'Rewards',
        color: AppTokens.accentAmber,
        onTap: () => Navigator.pushNamed(context, '/reward_history'),
      ),
      _TileSpec(
        icon: Icons.settings_outlined,
        label: 'Settings',
        color: AppTokens.accentTeal,
        onTap: () => Navigator.pushNamed(context, '/settings'),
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
  const _NearYouSection({required this.controller, required this.ownReports});
  final bool ownReports;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        // Section header
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              ownReports ? 'Your recent reports' : 'Near you',
              style: AppTokens.sectionTitle(),
            ),
            TextButton(
              onPressed: () => Navigator.pushNamed(
                context,
                ownReports ? '/my_reports' : '/nearby_incidents',
              ),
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
              'No reports available.',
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

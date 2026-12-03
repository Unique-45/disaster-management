import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../profile/widgets/profile_bottom_nav.dart';
import '../../core/constants/app_constants.dart';
import '../../core/theme/app_tokens.dart';
import '../../data/remote/api_client.dart';
import '../report_emergency/open_sos_report.dart';
import 'home_controller.dart';
import '../weather/local_conditions.dart';
import '../weather/local_conditions_cards.dart';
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
    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: const Text('ResQ-Safe'),
        actions: [
          Semantics(
            label: 'User profile',
            child: CitizenHeaderButton(
              icon: Icons.person_outline_rounded,
              tooltip: 'Open profile',
              onPressed: () => Navigator.pushNamed(context, '/profile'),
            ),
          ),
        ],
      ),
      body: RefreshIndicator(
        color: AppTokens.emergencyRed,
        onRefresh: () async {
          await Future.wait([
            controller.loadDashboard(),
            if (context.read<LocalConditions?>() case final conditions?)
              conditions.refresh(),
          ]);
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: CitizenScaffold.pageInsets,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ConnectivityPill(
                connectivity: controller.connectivity,
                pendingSyncCount: controller.pendingSyncCount,
              ),
              const SizedBox(height: 14),
              // 2. Risk card (top alert only)
              if (context.read<LocalConditions?>() != null) ...[
                const PublishedAlertsCard(),
                const SizedBox(height: 10),
                const LocalWeatherCard(),
              ] else
                _RiskCardSection(controller: controller, connected: live),
              const SizedBox(height: 24),

              // 3. SOS block + category pills
              _SosSection(),
              const SizedBox(height: 24),

              Text('Quick actions', style: AppTokens.sectionTitle()),
              const SizedBox(height: 10),
              _QuickActionsSection(connected: live),
              const SizedBox(height: 24),

              if (!live)
                const ListTile(
                  leading: Icon(Icons.science_outlined),
                  title: Text('Simulated reports and alerts'),
                ),
              // 5. Near you (max 3 incidents)
              if (live)
                Wrap(
                  children: [
                    if (const bool.fromEnvironment('RESQ_LOCAL_DEMO') &&
                        const bool.fromEnvironment('RESQ_GROUND_REPORTS'))
                      TextButton.icon(
                        icon: const Icon(Icons.add_a_photo_outlined),
                        label: const Text('Ground reports'),
                        onPressed: () =>
                            Navigator.pushNamed(context, '/ground_reports'),
                      ),
                    TextButton.icon(
                      icon: const Icon(Icons.notifications_active_outlined),
                      label: const Text('Nearby emergency inbox'),
                      onPressed: () =>
                          Navigator.pushNamed(context, '/nearby_inbox'),
                    ),
                  ],
                ),
              _NearYouSection(controller: controller, ownReports: live),
              const SizedBox(height: 16),

              // 6. Footer disclaimer
              _FooterDisclaimer(),
            ],
          ),
        ),
      ),
      bottomNavigationBar: const CitizenNavigation(
        current: CitizenDestination.home,
      ),
    );
  }
}

// ── 2. Risk card ─────────────────────────────────────────────────────────────

class _RiskCardSection extends StatelessWidget {
  final HomeController controller;
  const _RiskCardSection({required this.controller, required this.connected});
  final bool connected;

  @override
  Widget build(BuildContext context) {
    if (controller.isLoading && controller.activeAlerts.isEmpty) {
      return const SizedBox(
        height: 84,
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (controller.activeAlerts.isEmpty) {
      if (connected) {
        return Card(
          margin: EdgeInsets.zero,
          child: ListTile(
            leading: const Icon(Icons.campaign_outlined),
            title: const Text('Check area alerts'),
            subtitle: const Text('See published alerts for a location'),
            trailing: const Icon(Icons.chevron_right_rounded),
            onTap: () => Navigator.pushNamed(context, '/area_alerts'),
          ),
        );
      }
      final unavailable = controller.alertError != null;
      final color = unavailable ? AppTokens.textInk : AppTokens.successGreen;
      return Container(
        padding: const EdgeInsets.all(AppTokens.gapL),
        decoration: BoxDecoration(
          color: unavailable ? AppTokens.card : AppTokens.greenSoft,
          borderRadius: BorderRadius.circular(AppTokens.radiusCard),
          border: Border.all(color: color.withValues(alpha: 0.3)),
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
                controller.alertError ??
                    'The alert feed has no current alerts.',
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

class _SosSection extends StatelessWidget {
  const _SosSection();

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<HomeController>();
    return Center(
      child: Column(
        children: [
          SosButton(
            onTap: controller.isSubmittingQuickSos
                ? null
                : () => openSosReport(context),
            caption: 'Tap to open report',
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
  const _QuickActionsSection({required this.connected});
  final bool connected;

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
      if (connected)
        _TileSpec(
          icon: Icons.cloud_outlined,
          label: 'Local weather',
          color: AppTokens.accentBlue,
          onTap: () => Navigator.pushNamed(context, '/weather'),
        ),
    ];

    final largeText = MediaQuery.textScalerOf(context).scale(14) > 19;
    return GridView(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: largeText ? 2 : 3,
        crossAxisSpacing: AppTokens.gapM,
        mainAxisSpacing: AppTokens.gapM,
        mainAxisExtent: largeText ? 144 : 116,
      ),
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
            Expanded(
              child: Text(
                ownReports ? 'Your recent reports' : 'Near you',
                style: AppTokens.sectionTitle(),
              ),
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
                style: const TextStyle(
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

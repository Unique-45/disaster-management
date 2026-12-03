import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../profile/widgets/profile_bottom_nav.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/citizen_page.dart';
import '../../core/widgets/freshness_badge.dart';
import '../../core/widgets/status_badge.dart';
import '../../data/remote/api_client.dart';
import '../../models/app_alert.dart';
import '../../models/sync_state.dart';
import 'alerts_controller.dart';
import '../weather/local_conditions.dart';
import '../weather/local_conditions_cards.dart';

class AlertsScreen extends StatelessWidget {
  const AlertsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final area = context.watch<LocalConditions?>();
    if (area != null) {
      return CitizenScaffold(
        bottomNavigationBar: const CitizenNavigation(current: CitizenDestination.alerts),
        appBar: CitizenAppBar(
          title: const Text('Disaster & Weather Alerts'),
          actions: [
            IconButton(
              icon: const Icon(Icons.refresh_rounded),
              tooltip: 'Refresh weather and alerts',
              onPressed: area.refreshing ? null : area.refresh,
            ),
          ],
        ),
        body: CitizenPage(
          onRefresh: area.refresh,
          children: const [
            LocalWeatherCard(),
            PublishedAlertsCard(showAll: true),
            Card(
              margin: EdgeInsets.zero,
              child: ListTile(
                leading: Icon(Icons.info_outline),
                title: Text('External warning feed'),
                subtitle: Text('An external warning provider has yet to be configured. Published area alerts appear above.'),
              ),
            ),
          ],
        ),
      );
    }
    final controller = context.watch<AlertsController>();
    final connected = context.read<ApiClient?>() != null;
    final theme = Theme.of(context);

    return CitizenScaffold(
      bottomNavigationBar: const CitizenNavigation(current: CitizenDestination.alerts),
      appBar: CitizenAppBar(
        title: const Text('Disaster & Weather Alerts'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh weather warnings',
            onPressed: controller.isLoading ? null : controller.loadAlerts,
          ),
        ],
      ),
      body: CitizenPage(
        onRefresh: controller.loadAlerts,
        children: [
          if (connected)
            Card(
              margin: EdgeInsets.zero,
              color: theme.colorScheme.secondaryContainer,
              child: Column(
                children: [
                  ListTile(
                    leading: const Icon(Icons.campaign_outlined),
                    title: const Text('Area disaster alerts'),
                    subtitle: const Text(
                      'Alerts published through ResQ-Safe 360',
                    ),
                    trailing: const Icon(Icons.chevron_right_rounded),
                    onTap: () => Navigator.pushNamed(context, '/area_alerts'),
                  ),
                  const Divider(height: 1, indent: 56, endIndent: 16),
                  ListTile(
                    leading: const Icon(Icons.cloud_outlined),
                    title: const Text('Local weather'),
                    subtitle: const Text('Current conditions and forecast'),
                    trailing: const Icon(Icons.chevron_right_rounded),
                    onTap: () => Navigator.pushNamed(context, '/weather'),
                  ),
                ],
              ),
            ),
          Text(
            connected ? 'External warning feed' : 'Alert feed',
            style: theme.textTheme.titleLarge,
          ),
          if (controller.isLoading) const LinearProgressIndicator(),
          if (controller.alerts.isEmpty && !controller.isLoading)
            Card(
              margin: EdgeInsets.zero,
              child: ListTile(
                leading: Icon(
                  controller.errorMessage == null
                      ? Icons.notifications_none_rounded
                      : Icons.cloud_off_outlined,
                ),
                title: Text(
                  controller.errorMessage ??
                      'The alert feed returned no alerts.',
                ),
                trailing: controller.errorMessage == null
                    ? null
                    : TextButton(
                        onPressed: controller.loadAlerts,
                        child: const Text('Retry'),
                      ),
              ),
            ),
          if (controller.showingCache)
            Card(
              margin: EdgeInsets.zero,
              child: ListTile(
                leading: const Icon(Icons.cloud_off_outlined),
                title: const Text('Showing saved alerts'),
                subtitle: Text(
                  [
                    controller.errorMessage ??
                        'The source could not be refreshed.',
                    if (controller.lastSuccessfulRead case final lastRead?)
                      'Last successful check · ${DateTimeUtils.formatForDisplay(lastRead)}',
                  ].join('\n'),
                ),
              ),
            ),
          for (final alert in controller.alerts)
            _WarningCard(alert: alert, cached: controller.showingCache),
        ],
      ),
    );
  }
}

class _WarningCard extends StatelessWidget {
  const _WarningCard({required this.alert, required this.cached});

  final AppAlert alert;
  final bool cached;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final freshness = alert.evaluatedFreshness;
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(alert.title, style: theme.textTheme.titleMedium),
            const SizedBox(height: 6),
            Text(alert.sourceType.label, style: theme.textTheme.labelLarge),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                StatusBadge.severity(alert.severity),
                FreshnessBadge(
                  freshness: cached && freshness == FreshnessState.current
                      ? FreshnessState.cached
                      : freshness,
                ),
                if (alert.area != null) Chip(label: Text(alert.area!)),
              ],
            ),
            const SizedBox(height: 12),
            Text(alert.message),
            const SizedBox(height: 12),
            if (alert.sourceName != null) Text('Source · ${alert.sourceName}'),
            if (alert.receivedAt.millisecondsSinceEpoch > 0)
              Text(
                'Retrieved · ${DateTimeUtils.formatForDisplay(alert.receivedAt)}',
              ),
            if (alert.issuedAt != null)
              Text(
                'Issued · ${DateTimeUtils.formatForDisplay(alert.issuedAt)}',
              ),
            if (alert.validUntil != null)
              Text(
                'Valid until · ${DateTimeUtils.formatForDisplay(alert.validUntil)}',
              ),
          ],
        ),
      ),
    );
  }
}

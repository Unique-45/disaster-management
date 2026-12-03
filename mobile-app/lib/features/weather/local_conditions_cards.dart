import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/utils/date_time_utils.dart';
import 'local_conditions.dart';
import 'weather_condition.dart';

class LocalWeatherCard extends StatelessWidget {
  const LocalWeatherCard({super.key});

  @override
  Widget build(BuildContext context) {
    final conditions = context.watch<LocalConditions?>();
    final data = conditions?.usableForecast;
    final temperature = data?['current']['temperatureC'];
    final time = DateTime.tryParse(
      data?['current']['validAt']?.toString() ?? '',
    );
    return Card(
      margin: EdgeInsets.zero,
      color: const Color(0xFFE6F0FF),
      child: ListTile(
        leading: Icon(
          data == null ? Icons.cloud_off_outlined : Icons.cloud_outlined,
        ),
        title: Text(
          temperature is num
              ? 'Local weather · $temperature °C'
              : 'Local weather',
        ),
        subtitle: Text(
          [
            if (conditions?.point != null) conditions!.areaLabel,
            ?weatherCondition(data?['current']['weatherCode']),
            if (data != null)
              '${conditions!.forecastStale ? 'Saved / stale forecast' : data['source']}${time == null ? '' : ' · ${DateTimeUtils.formatForDisplay(time)}'}'
            else if (conditions?.refreshing == true)
              'Checking current conditions…'
            else if (conditions?.point != null)
              conditions?.weatherError ?? 'Current weather unavailable.'
            else
              'Allow location or choose an area.',
          ].join('\n'),
        ),
        trailing: const Icon(Icons.chevron_right_rounded),
        onTap: () => Navigator.pushNamed(context, '/weather'),
      ),
    );
  }
}

class PublishedAlertsCard extends StatelessWidget {
  const PublishedAlertsCard({super.key, this.showAll = false});

  final bool showAll;

  @override
  Widget build(BuildContext context) {
    final status = context.watch<LocalConditions?>();
    final warnings = status?.activeWarnings.toList() ?? [];
    final current = status?.warningsCurrent == true;
    final title = switch ((current, warnings.isNotEmpty)) {
      (true, true) => 'Active disaster alerts',
      (true, false) => 'No active published alerts',
      (false, true) => 'Saved disaster alerts',
      (false, false) => 'Area alert status unavailable',
    };
    return Card(
      margin: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ListTile(
            leading: Icon(
              warnings.isNotEmpty
                  ? Icons.warning_amber_rounded
                  : current
                  ? Icons.check_circle_outline
                  : Icons.campaign_outlined,
            ),
            title: Text(
              status?.refreshing == true && status?.checkedWarningsAt == null
                  ? 'Checking area alerts…'
                  : title,
            ),
            subtitle: Text(
              [
                if (status?.point != null) status!.areaLabel,
                ?status?.warningError,
                if (status?.point == null)
                  'Choose an area to check published alerts.',
                if (status?.checkedWarningsAt case final time?)
                  'Checked ${DateTimeUtils.formatForDisplay(time)}',
              ].join('\n'),
            ),
            trailing: const Icon(Icons.chevron_right_rounded),
            onTap: () => Navigator.pushNamed(
              context,
              '/area_alerts',
              arguments: status?.point,
            ),
          ),
          for (final warning in showAll ? warnings : warnings.take(1))
            ListTile(
              leading: const Icon(Icons.campaign_outlined),
              title: Text(warning['title'] as String),
              subtitle: Text(
                [
                  if (warning['sourceKind'] == 'DEMO') 'Simulation',
                  '${warning['severity']} · ${warning['sourceKind'] == 'DEMO' ? 'Local exercise' : warning['source']}',
                  if (showAll) warning['description'] as String,
                ].join('\n'),
              ),
              onTap: () => Navigator.pushNamed(
                context,
                '/area_alerts',
                arguments: status?.point,
              ),
            ),
        ],
      ),
    );
  }
}

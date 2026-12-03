import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/app_error_view.dart';
import '../../core/widgets/loading_view.dart';
import '../../core/widgets/status_badge.dart';
import '../../data/remote/api_client.dart';
import '../../models/emergency.dart' show EmergencyReport, IncidentStatus;
import '../assistance/community_screen.dart';
import 'incident_details_controller.dart';
import 'sos_followups.dart';

class IncidentDetailsScreen extends StatefulWidget {
  final String incidentId;

  const IncidentDetailsScreen({super.key, required this.incidentId});

  @override
  State<IncidentDetailsScreen> createState() => _IncidentDetailsScreenState();
}

class _IncidentDetailsScreenState extends State<IncidentDetailsScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<IncidentDetailsController>().loadDetails(widget.incidentId);
    });
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<IncidentDetailsController>();
    final incident = controller.incident;

    return CitizenScaffold(
      appBar: CitizenAppBar(title: const Text('Incident Details')),
      body: controller.isLoading
          ? const LoadingView(message: 'Loading incident details...')
          : controller.errorMessage != null
          ? AppErrorView(
              message: controller.errorMessage!,
              onRetry: () => controller.loadDetails(widget.incidentId),
            )
          : incident == null
          ? const Center(child: Text('Incident not found'))
          : SingleChildScrollView(
              padding: CitizenScaffold.pageInsets,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // 1. Mandatory Academic / Prototype Safety Notice
                  _buildSafetyDisclaimer(),
                  if (const bool.fromEnvironment('RESQ_LOCAL_DEMO') &&
                      incident.incidentId != null && context.read<ApiClient?>() != null)
                    _Volunteers(incidentId: incident.incidentId!),
                  if (const bool.fromEnvironment('RESQ_LOCAL_DEMO') &&
                      incident.incidentId != null && context.read<ApiClient?>() != null &&
                      !const {IncidentStatus.resolutionConfirmed, IncidentStatus.rejected, IncidentStatus.duplicate}.contains(incident.incidentStatus))
                    TextButton(
                      onPressed: () => Navigator.push<bool>(context, MaterialPageRoute(
                        builder: (_) => CommunityListingScreen(
                          api: context.read<ApiClient>(), incidentId: incident.incidentId,
                        ),
                      )),
                      child: const Text('Request supplies for this incident'),
                    ),
                  const SizedBox(height: 16),

                  // 2. Incident Summary Card
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  incident.type.label,
                                  style: const TextStyle(
                                    fontSize: 20,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                              ),
                              StatusBadge.severity(incident.severity),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Incident ID: ${incident.incidentId ?? incident.clientReportId}',
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textMuted,
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            incident.description,
                            style: const TextStyle(fontSize: 15, height: 1.4),
                          ),
                          const SizedBox(height: 16),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              StatusBadge.syncState(incident.syncState),
                              StatusBadge.verification(
                                incident.verificationStatus,
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),

                  if (incident.isQuickSos && incident.incidentId != null && controller.showsHistory)
                    SosFollowups(
                      key: ValueKey(incident.incidentId),
                      incidentId: incident.incidentId!,
                      api: context.read<ApiClient>(),
                      closed: const {IncidentStatus.resolutionConfirmed, IncidentStatus.rejected,
                        IncidentStatus.duplicate}.contains(incident.incidentStatus),
                    ),
                  // 3. Location Details Card
                  _buildLocationCard(incident),
                  const SizedBox(height: 16),

                  // 4. Incident Status & Timestamps Card
                  _buildMetadataCard(incident),
                  const SizedBox(height: 20),

                  // 5. Assistance Offers Section
                  if (controller.showsHistory)
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Status history',
                              style: Theme.of(context).textTheme.titleMedium,
                            ),
                            if (controller.historyUnavailable)
                              const Text(
                                'History unavailable. Refresh when connected.',
                              ),
                            if (controller.history.isEmpty &&
                                !controller.historyUnavailable)
                              const Text(
                                'Status history appears after a backend acknowledgement.',
                              ),
                            ...controller.history.map(
                              (entry) => ListTile(
                                contentPadding: EdgeInsets.zero,
                                leading: const Icon(Icons.history),
                                title: Text(entry.status.label),
                                subtitle: Text(
                                  DateTimeUtils.formatForDisplay(entry.time),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  _buildAssistanceSection(context, controller, incident),
                ],
              ),
            ),
    );
  }

  Widget _buildSafetyDisclaimer() {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF3E0),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: const Color(0xFFFFB74D)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(
            Icons.warning_amber_rounded,
            color: Color(0xFFE65100),
            size: 20,
          ),
          const SizedBox(width: 8),
          const Expanded(
            child: Text(
              'A user-generated report is unverified until officially confirmed. '
              'Volunteer assistance is not guaranteed professional rescue.',
              style: TextStyle(fontSize: 12, color: Color(0xFF5D4037)),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLocationCard(dynamic incident) {
    final loc = incident.location;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Row(
              children: [
                Icon(Icons.location_on, color: AppColors.primary, size: 20),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Location & Coordinates',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (loc != null) ...[
              Text(
                'Coordinates: ${loc.latitude.toStringAsFixed(4)}, ${loc.longitude.toStringAsFixed(4)}',
                style: const TextStyle(
                  fontWeight: FontWeight.w600,
                  fontSize: 13,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Recorded source: ${loc.source.label}',
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Captured: ${loc.ageDescription}',
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textMuted,
                ),
              ),
            ] else ...[
              const Text(
                'No GPS or manual coordinates attached to this report.',
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildMetadataCard(dynamic incident) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Status & Lifecycle',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
            ),
            const SizedBox(height: 12),
            _buildMetaRow(
              'Reported At:',
              DateTimeUtils.formatForDisplay(incident.createdAt),
            ),
            _buildMetaRow(
              'Last Updated:',
              DateTimeUtils.formatForDisplay(incident.updatedAt),
            ),
            _buildMetaRow('Incident Status:', incident.incidentStatus.label),
            if (incident.serverReceivedAt != null)
              _buildMetaRow('Server Acknowledged:', incident.serverReceivedAt!),
          ],
        ),
      ),
    );
  }

  Widget _buildMetaRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 140,
            child: Text(
              label,
              style: const TextStyle(
                fontSize: 13,
                color: AppColors.textSecondary,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAssistanceSection(
    BuildContext context,
    IncidentDetailsController controller,
    EmergencyReport incident,
  ) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Expanded(
                  child: Text(
                    'Community Assistance',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                  ),
                ),
                if (!controller.showsHistory) TextButton.icon(
                  onPressed: () => Navigator.pushNamed(
                    context, '/assistance', arguments: incident.incidentId ?? (controller.showsHistory ? null : incident.clientReportId),
                  ),
                  icon: const Icon(Icons.volunteer_activism, size: 16),
                  label: const Text('Offer Help'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (controller.offersUnavailable)
              const Text('Could not confirm assistance information. Refresh when connected.')
            else if (controller.offers.isEmpty)
              const Text(
                'No volunteer assistance offers recorded yet.',
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              )
            else
              ...controller.offers.map(
                (offer) => Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.check_circle_outline,
                        color: Color(0xFF2E7D32),
                        size: 16,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          [offer.offerType.label, offer.workflowLabel, offer.message].whereType<String>().join(' · '),
                          style: const TextStyle(fontSize: 13),
                        ),
                      ),
                      if (offer.canReview)
                        PopupMenuButton<String>(
                          tooltip: 'Review assistance offer',
                          enabled: !controller.updatingOffer,
                          onSelected: (status) => controller.reviewOffer(offer.clientActionId, status),
                          itemBuilder: (_) => const [
                            PopupMenuItem(value: 'ACCEPTED', child: Text('Accept offer')),
                            PopupMenuItem(value: 'DECLINED', child: Text('Decline offer')),
                          ],
                        ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}


class _Volunteers extends StatefulWidget {
  const _Volunteers({required this.incidentId});
  final String incidentId;

  @override
  State<_Volunteers> createState() => _VolunteersState();
}

class _VolunteersState extends State<_Volunteers> {
  Map<String, dynamic>? _data;
  String? _error;

  Future<void> _load() async {
    try {
      final response = await context.read<ApiClient>().get(
        '/api/v1/incident-volunteers/${widget.incidentId}',
      );
      final data = response['data'];
      if (!mounted) return;
      setState(() {
        _data = data is Map<String, dynamic> ? data : null;
        _error = _data == null ? 'Volunteer responses are unavailable.' : null;
      });
    } catch (_) {
      if (mounted) setState(() => _error = 'Could not refresh volunteer responses.');
    }
  }

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      TextButton.icon(
        icon: const Icon(Icons.refresh),
        onPressed: _load,
        label: const Text('Refresh nearby volunteer responses'),
      ),
      if (_error case final error?) Text(error),
      if (_data?['queuedAt'] != null) ...[
        Text('${_data?['inboxEntries']} in-app inbox entries · ${_data?['recipientOpens']} opened · ${_data?['recipientAcknowledgements'] ?? 0} acknowledged'),
        if (_data?['active'] != true) const Text('Responses closed'),
        for (final item in (_data?['items'] as List?) ?? const [])
          if (item is Map) Text('Nearby volunteer · ${item['response']}'),
      ],
    ],
  );
}

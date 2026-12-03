import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../../core/constants/app_constants.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_time_utils.dart';
import '../../core/widgets/loading_view.dart';
import '../../core/widgets/status_badge.dart';
import '../../models/assistance_offer.dart';
import 'assistance_controller.dart';

class AssistanceScreen extends StatefulWidget {
  const AssistanceScreen({
    super.key,
    this.incidentId,
    this.nearbyNotificationId,
    this.connected = false,
  });

  final String? incidentId;
  final String? nearbyNotificationId;
  final bool connected;

  @override
  State<AssistanceScreen> createState() => _AssistanceScreenState();
}

class _AssistanceScreenState extends State<AssistanceScreen> {
  final _msgController = TextEditingController();
  OfferType _selectedType = OfferType.supplies;

  @override
  void dispose() {
    _msgController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AssistanceController>();
    final incidentId =
        widget.incidentId ?? (widget.connected ? null : 'inc_1001');

    return CitizenScaffold(
      appBar: CitizenAppBar(title: const Text('Community Assistance')),
      body: SingleChildScrollView(
        padding: CitizenScaffold.pageInsets,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 1. Mandatory Volunteer Safety Reminder per README §5.7 & §13
            _buildSafetyBanner(),
            const SizedBox(height: 16),

            if (controller.successMessage != null) ...[
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFE8F5E9),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFF81C784)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.check_circle, color: Color(0xFF2E7D32)),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        controller.successMessage!,
                        style: const TextStyle(
                          color: Color(0xFF1B5E20),
                          fontSize: 13,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
            ],

            if (controller.errorMessage case final message?)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(
                  message,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ),
            if (incidentId == null && widget.nearbyNotificationId == null)
              const Text(
                'Open an eligible incident to offer food, water or supplies.',
              )
            else
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Offer Volunteer Assistance',
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 16,
                        ),
                      ),
                      const SizedBox(height: 12),
                      const Text(
                        'Assistance Category:',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        children:
                            (widget.connected
                                    ? [OfferType.supplies]
                                    : OfferType.values)
                                .map((type) {
                                  final isSel = _selectedType == type;
                                  return ChoiceChip(
                                    label: Text(
                                      type.label,
                                      style: const TextStyle(fontSize: 12),
                                    ),
                                    selected: isSel,
                                    onSelected: (_) =>
                                        setState(() => _selectedType = type),
                                  );
                                })
                                .toList(),
                      ),
                      const SizedBox(height: 14),
                      TextField(
                        controller: _msgController,
                        maxLines: 3,
                        decoration: const InputDecoration(
                          hintText:
                              'e.g., Can provide 10 clean drinking water cans from safe perimeter...',
                        ),
                      ),
                      const SizedBox(height: 16),
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton(
                          onPressed: controller.isSubmitting
                              ? null
                              : () async {
                                  final message = _msgController.text;
                                  final confirmed = await controller
                                      .submitOffer(
                                        incidentId: incidentId ?? '',
                                        nearbyNotificationId:
                                            widget.nearbyNotificationId,
                                        offerType: _selectedType,
                                        message: message,
                                      );
                                  if (mounted &&
                                      confirmed &&
                                      _msgController.text == message) {
                                    _msgController.clear();
                                  }
                                },
                          child: controller.isSubmitting
                              ? const CircularProgressIndicator(
                                  color: Colors.white,
                                )
                              : const Text('SUBMIT ASSISTANCE OFFER'),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            const SizedBox(height: 24),

            // 3. My Submitted Offers List
            const Text(
              'Your Submitted Offers',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 17),
            ),
            const SizedBox(height: 12),
            if (controller.isLoading)
              const LoadingView(message: 'Loading your offers...')
            else if (controller.myOffers.isEmpty &&
                controller.errorMessage == null)
              const Text(
                'You have not submitted any volunteer offers yet.',
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              )
            else
              ...controller.myOffers.map(
                (offer) => Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Text(
                              offer.offerType.label,
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 14,
                              ),
                            ),
                            const Spacer(),
                            StatusBadge.syncState(offer.syncState),
                          ],
                        ),
                        if (offer.workflowLabel case final label?) Text(label),
                        if (widget.connected && offer.workflowStatus != null)
                          Wrap(
                            spacing: 8,
                            children: [
                              if (offer.workflowStatus == 'ACCEPTED')
                                _action(
                                  controller,
                                  offer.clientActionId,
                                  'IN_PROGRESS',
                                  'Start assistance',
                                ),
                              if (offer.workflowStatus == 'IN_PROGRESS')
                                _action(
                                  controller,
                                  offer.clientActionId,
                                  'COMPLETED',
                                  'Report completion',
                                ),
                              if (const [
                                'OFFERED',
                                'ACCEPTED',
                                'IN_PROGRESS',
                              ].contains(offer.workflowStatus))
                                _action(
                                  controller,
                                  offer.clientActionId,
                                  'CANCELLED',
                                  'Withdraw offer',
                                ),
                            ],
                          ),
                        const SizedBox(height: 6),
                        Text(
                          offer.message,
                          style: const TextStyle(fontSize: 13),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Recorded: ${DateTimeUtils.formatRelativeAge(offer.createdAt)}',
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _action(
    AssistanceController controller,
    String id,
    String status,
    String label,
  ) {
    return TextButton(
      onPressed: controller.isSubmitting
          ? null
          : () => controller.updateStatus(id, status),
      child: Text(label),
    );
  }

  Widget _buildSafetyBanner() {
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
          const Icon(Icons.shield_outlined, color: Color(0xFFE65100), size: 20),
          const SizedBox(width: 8),
          const Expanded(
            child: Text(
              AppConstants.volunteerSafetyNotice,
              style: TextStyle(fontSize: 12, color: Color(0xFF5D4037)),
            ),
          ),
        ],
      ),
    );
  }
}

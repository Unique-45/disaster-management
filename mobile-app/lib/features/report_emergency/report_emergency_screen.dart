import 'dart:async';

import '../../core/widgets/citizen_scaffold.dart';
import '../../core/widgets/browser_photo_capture.dart';
import '../../services/photo_service.dart' show photoSizeInMb;
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart'
    show TargetPlatform, defaultTargetPlatform, kIsWeb;
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../core/theme/app_colors.dart';
import '../../core/widgets/status_badge.dart';
import '../../data/local/protected_report_store.dart';
import '../../data/remote/api_client.dart';
import '../../models/emergency.dart';
import '../../models/sync_state.dart';
import '../home/home_controller.dart';
import '../home/widgets/sos_button.dart';
import '../settings/offline_relay_screen.dart';
import 'report_emergency_controller.dart';
import 'report_pin_picker.dart';

class ReportEmergencyScreen extends StatefulWidget {
  const ReportEmergencyScreen({
    super.key,
    this.sosElapsed,
    this.freshDraft = false,
  });

  final bool freshDraft;

  final Duration Function()? sosElapsed;

  @override
  State<ReportEmergencyScreen> createState() => _ReportEmergencyScreenState();
}

class _ReportEmergencyScreenState extends State<ReportEmergencyScreen>
    with WidgetsBindingObserver {
  static const _sosWindow = Duration(seconds: 5);
  Timer? _sosTimer;
  QuickSosPreparation? _sosPreparation;
  bool _sosArmed = false;
  bool _quickConfirmed = false;
  int _sosSeconds = 5;

  bool get _canConfirmSos =>
      mounted &&
      _sosArmed &&
      widget.sosElapsed!() < _sosWindow &&
      (ModalRoute.of(context)?.isCurrent ?? false);

  @override
  void initState() {
    super.initState();
    if (widget.freshDraft) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) context.read<ReportEmergencyController>().reset();
      });
    }
    if (widget.sosElapsed == null) return;
    WidgetsBinding.instance.addObserver(this);
    _sosArmed = true;
    final home = context.read<HomeController>();
    _sosPreparation = home.prepareQuickSos(
      DateTime.now(),
      () => _canConfirmSos,
    );
    _sosTimer = Timer.periodic(const Duration(milliseconds: 100), (_) {
      if (!_canConfirmSos) {
        _disarmSos();
        return;
      }
      final preparation = _sosPreparation!;
      final warning = preparation.warning;
      context.read<ReportEmergencyController>().prefillSos(
        location: preparation.location,
        type: warning?.type,
        severity: warning?.severity,
      );
      final remaining = _sosWindow - widget.sosElapsed!();
      final seconds = (remaining.inMilliseconds / 1000).ceil().clamp(1, 5);
      if (_sosSeconds != seconds) setState(() => _sosSeconds = seconds);
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) _disarmSos();
  }

  void _disarmSos() {
    _sosTimer?.cancel();
    if (!_sosArmed) return;
    setState(() => _sosArmed = false);
  }

  void _confirmSos() {
    final form = context.read<ReportEmergencyController>();
    if (!_canConfirmSos || form.isSubmitting || _quickConfirmed) {
      _disarmSos();
      return;
    }
    _disarmSos();
    setState(() => _quickConfirmed = true);
    unawaited(
      context.read<HomeController>().triggerQuickSos(prepared: _sosPreparation),
    );
  }

  Widget _sosFeedback(HomeController home) {
    final canRelay = !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
    final store = canRelay ? context.read<ProtectedReportStore?>() : null;
    final api = canRelay ? context.read<ApiClient?>() : null;
    final waitingForServer = switch (home.lastQuickSosReport?.syncState) {
      SyncState.pending ||
      SyncState.retryRequired ||
      SyncState.localOnly => true,
      _ => false,
    };
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (home.isSubmittingQuickSos) const CircularProgressIndicator(),
            Semantics(
              liveRegion: true,
              child: Text(
                home.isSubmittingQuickSos
                    ? 'Submitting Quick SOS…'
                    : home.quickSosMessage ??
                          'Quick SOS server delivery is unconfirmed.',
                textAlign: TextAlign.center,
              ),
            ),
            if (!home.isSubmittingQuickSos &&
                waitingForServer &&
                store != null &&
                api != null)
              OutlinedButton.icon(
                onPressed: () => Navigator.of(context).push<void>(
                  MaterialPageRoute(
                    builder: (_) => OfflineRelayScreen(store: store, api: api),
                  ),
                ),
                icon: const Icon(Icons.bluetooth_outlined),
                label: const Text('Open offline SOS relay'),
              ),
            TextButton(
              onPressed: () => Navigator.pushNamed(context, '/my_reports'),
              child: const Text('My Reports'),
            ),
          ],
        ),
      ),
    );
  }

  final _formKey = GlobalKey<FormState>();
  final _submissionFeedback = GlobalKey();
  final _descController = TextEditingController();
  final _latController = TextEditingController();
  final _lngController = TextEditingController();
  final _affectedPeopleController = TextEditingController();
  final _extraNotesController = TextEditingController();
  Object? _submittedFields;

  @override
  void dispose() {
    _sosTimer?.cancel();
    if (widget.sosElapsed != null) WidgetsBinding.instance.removeObserver(this);
    _descController.dispose();
    _latController.dispose();
    _lngController.dispose();
    _affectedPeopleController.dispose();
    _extraNotesController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<ReportEmergencyController>();
    final result = controller.submissionResult;
    final rejected = result?.syncState == SyncState.failedPermanently;
    if (rejected) _submittedFields ??= _reportFields(controller);
    final feedback =
        controller.errorMessage ??
        (rejected
            ? 'The server rejected this report. Review and correct the details before submitting again.'
            : null);
    final canSubmit =
        !controller.isSubmitting &&
        !controller.isPickingPhoto &&
        (!rejected || _reportFields(controller) != _submittedFields);

    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: const Text('Report Emergency'),
        bottom: _sosArmed
            ? PreferredSize(
                preferredSize: const Size.fromHeight(74),
                child: Column(
                  children: [
                    Semantics(
                      liveRegion: true,
                      child: Text('Preparing Quick SOS · $_sosSeconds s'),
                    ),
                    Wrap(
                      spacing: 8,
                      alignment: WrapAlignment.center,
                      children: [
                        SosButton(
                          compact: true,
                          onTap: _confirmSos,
                          caption: 'SOS · Confirm now',
                        ),
                        TextButton(
                          onPressed: _disarmSos,
                          child: const Text('Cancel SOS'),
                        ),
                      ],
                    ),
                  ],
                ),
              )
            : null,
      ),
      body: _quickConfirmed
          ? _sosFeedback(context.watch<HomeController>())
          : result != null && !rejected
          ? _buildSuccessView(context, controller)
          : SingleChildScrollView(
              padding: CitizenScaffold.pageInsets,
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildDisclaimers(),
                    if (_sosPreparation?.warning case final warning?)
                      Text(
                        'Area advisory from ${warning.source}: ${warning.title}. '
                        'Review the suggested category and severity.',
                      ),
                    if (_sosPreparation?.weather case final weather?)
                      Text('Advisory weather: $weather'),
                    const SizedBox(height: 16),

                    if (feedback != null && _submittedFields == null) ...[
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFFEBEE),
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: AppColors.primary),
                        ),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.error_outline,
                              color: AppColors.primary,
                              size: 20,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                feedback,
                                style: const TextStyle(
                                  color: AppColors.primary,
                                  fontSize: 13,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                    ],

                    // 1. Emergency Type (§4.A)
                    const Text(
                      '1. Emergency Type *',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 8),
                    _buildTypeSelector(controller),
                    const SizedBox(height: 20),

                    // 2. Severity Level
                    const Text(
                      '2. Severity Level *',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 8),
                    _buildSeveritySelector(controller),
                    const SizedBox(height: 20),

                    // 3. Description with Speech-to-Text Microphone (§4.C)
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          '3. Description *',
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 15,
                          ),
                        ),
                        if (controller.isListeningSpeech)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFFEBEE),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: const Row(
                              children: [
                                SizedBox(
                                  width: 8,
                                  height: 8,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    valueColor: AlwaysStoppedAnimation(
                                      AppColors.primary,
                                    ),
                                  ),
                                ),
                                SizedBox(width: 6),
                                Text(
                                  'Recording...',
                                  style: TextStyle(
                                    color: AppColors.primary,
                                    fontSize: 11,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    TextFormField(
                      controller: _descController,
                      maxLines: 4,
                      maxLength: 500,
                      decoration: InputDecoration(
                        hintText:
                            'Describe what happened, any immediate hazards, or stranded persons... (Type or tap mic)',
                        suffixIcon: IconButton(
                          tooltip: controller.isListeningSpeech
                              ? 'Stop voice recording'
                              : 'Tap to speak description (Speech-to-Text)',
                          icon: Icon(
                            controller.isListeningSpeech
                                ? Icons.mic
                                : Icons.mic_none,
                            color: controller.isListeningSpeech
                                ? AppColors.primary
                                : AppColors.textSecondary,
                            size: 24,
                          ),
                          onPressed: () {
                            controller.toggleSpeechRecognition(
                              onTranscribed: (text) {
                                _descController.text = text;
                                _descController.selection =
                                    TextSelection.fromPosition(
                                      TextPosition(offset: text.length),
                                    );
                              },
                            );
                          },
                        ),
                      ),
                      onChanged: (val) => controller.setDescription(val),
                      validator: (val) {
                        if (val == null || val.trim().length < 5) {
                          return 'Please enter a description (at least 5 characters)';
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: 16),

                    // 4. Additional Information (§4.D - Optional)
                    const Text(
                      '4. Additional Information (Optional)',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Provide further details to assist responders. Optional.',
                      style: TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 12,
                      ),
                    ),
                    const SizedBox(height: 8),
                    _buildAdditionalDetailsSection(controller),
                    const SizedBox(height: 20),

                    // 5. Location Section (§4.B)
                    const Text(
                      '5. Emergency Location',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Coordinates help nearby rescue teams pinpoint the incident. If GPS is unavailable, you can submit manually or without coordinates.',
                      style: TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 12,
                      ),
                    ),
                    const SizedBox(height: 10),
                    _buildLocationSection(controller),
                    const SizedBox(height: 20),

                    Text(
                      context.read<ApiClient?>() == null
                          ? '6. Photo (Simulation)'
                          : '6. Optional photo',
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 8),
                    _buildPhotoSection(controller),
                    const SizedBox(height: 32),

                    if (kIsWeb && context.read<ApiClient?>() != null) ...[
                      const Text(
                        'An internet connection is required to submit this report.',
                      ),
                      const SizedBox(height: 8),
                    ],
                    if (feedback != null && _submittedFields != null) ...[
                      Semantics(
                        key: _submissionFeedback,
                        liveRegion: true,
                        child: Text(
                          feedback,
                          style: TextStyle(
                            color: Theme.of(context).colorScheme.error,
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                    ],
                    // Submit Button (§4.E)
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: canSubmit ? () => _submit(controller) : null,
                        child: controller.isSubmitting
                            ? const Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  SizedBox(
                                    height: 20,
                                    width: 20,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      valueColor: AlwaysStoppedAnimation<Color>(
                                        Colors.white,
                                      ),
                                    ),
                                  ),
                                  SizedBox(width: 12),
                                  Text('RECORDING EMERGENCY...'),
                                ],
                              )
                            : const Text('SUBMIT EMERGENCY REPORT'),
                      ),
                    ),
                    const SizedBox(height: 24),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _buildDisclaimers() {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFF1F8E9),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: const Color(0xFFC5E1A5)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.info_outline, color: Color(0xFF33691E), size: 20),
          const SizedBox(width: 8),
          const Expanded(
            child: Text(
              'Track this report in My Reports. A backend receipt confirms the server recorded the report. Team acknowledgement is recorded separately.',
              style: TextStyle(
                fontSize: 12,
                color: Color(0xFF33691E),
                height: 1.3,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTypeSelector(ReportEmergencyController controller) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: EmergencyType.values.map((type) {
        final isSelected = controller.type == type;
        return ChoiceChip(
          label: Text(type.label),
          selected: isSelected,
          selectedColor: AppColors.primary,
          labelStyle: TextStyle(
            color: isSelected ? Colors.white : AppColors.textPrimary,
            fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
            fontSize: 13,
          ),
          onSelected: (_) => controller.setType(type),
        );
      }).toList(),
    );
  }

  Widget _buildSeveritySelector(ReportEmergencyController controller) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children:
          [
            Severity.low,
            Severity.moderate,
            Severity.high,
            Severity.critical,
          ].map((sev) {
            final isSelected = controller.severity == sev;
            return ChoiceChip(
              label: Text(sev.label),
              selected: isSelected,
              selectedColor: switch (sev) {
                Severity.low => AppColors.severityLow,
                Severity.moderate => AppColors.severityModerate,
                Severity.high => AppColors.severityHigh,
                Severity.critical => AppColors.severityCritical,
                _ => AppColors.severityUnknown,
              },
              labelStyle: TextStyle(
                color: isSelected ? Colors.white : AppColors.textPrimary,
                fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
                fontSize: 13,
              ),
              onSelected: (_) => controller.setSeverity(sev),
            );
          }).toList(),
    );
  }

  Widget _buildAdditionalDetailsSection(ReportEmergencyController controller) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            TextFormField(
              controller: _affectedPeopleController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Estimated number of affected people (optional)',
                prefixIcon: Icon(Icons.people_outline),
              ),
              onChanged: (val) {
                controller.setAffectedPeopleCount(int.tryParse(val.trim()));
              },
            ),
            const SizedBox(height: 8),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text(
                'Urgent injuries or medical assistance required',
                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
              ),
              value: controller.hasInjuries,
              activeColor: AppColors.primary,
              onChanged: (val) => controller.setHasInjuries(val ?? false),
            ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text(
                'Persons trapped under debris / high water',
                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
              ),
              value: controller.isAnyoneTrapped,
              activeColor: AppColors.primary,
              onChanged: (val) => controller.setIsAnyoneTrapped(val ?? false),
            ),
            const SizedBox(height: 8),
            TextFormField(
              controller: _extraNotesController,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Additional emergency notes (optional)',
                hintText:
                    'Special hazards, landmark identifiers, trapped details...',
              ),
              onChanged: (val) => controller.setAdditionalNotes(val),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildLocationSection(ReportEmergencyController controller) {
    final loc = controller.location;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (loc != null) ...[
              Row(
                children: [
                  const Icon(
                    Icons.location_on,
                    color: AppColors.primary,
                    size: 20,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '${loc.source.label}: ${loc.latitude.toStringAsFixed(4)}, ${loc.longitude.toStringAsFixed(4)}',
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 13,
                      ),
                    ),
                  ),
                  if (loc.accuracyMeters != null)
                    Text(
                      '±${loc.accuracyMeters!.toStringAsFixed(0)}m',
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textMuted,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                'Captured: ${loc.ageDescription}',
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textMuted,
                ),
              ),
              const SizedBox(height: 10),
            ] else ...[
              const Row(
                children: [
                  Icon(
                    Icons.location_off_outlined,
                    color: AppColors.textMuted,
                    size: 20,
                  ),
                  SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      'No location attached yet',
                      style: TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 13,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
            ],
            Wrap(
              spacing: 8,
              children: [
                OutlinedButton.icon(
                  onPressed: controller.isCapturingLocation
                      ? null
                      : () => controller.captureGpsLocation(),
                  icon: controller.isCapturingLocation
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.my_location, size: 16),
                  label: const Text('Capture GPS Location'),
                ),
                TextButton(
                  onPressed: controller.isCapturingLocation
                      ? null
                      : () => _showManualLocationDialog(context, controller),
                  child: const Text('Manual Coordinates'),
                ),
              ],
            ),
            Wrap(
              children: [
                if (ReportPinPicker.configuredTiles case final tiles?)
                  TextButton(
                    onPressed: controller.isCapturingLocation
                        ? null
                        : () async {
                            final pin =
                                await showDialog<
                                  ({double latitude, double longitude})
                                >(
                                  context: context,
                                  builder: (_) => ReportPinPicker(
                                    tiles: tiles,
                                    initial: controller.location,
                                  ),
                                );
                            if (context.mounted && pin != null) {
                              controller.setManualCoordinates(
                                pin.latitude,
                                pin.longitude,
                              );
                            }
                          },
                    child: const Text('Choose map pin'),
                  )
                else
                  const Text(
                    'Map unavailable. You can enter coordinates manually.',
                  ),
                TextButton(
                  onPressed: controller.isCapturingLocation
                      ? null
                      : () => _confirmLastKnown(context, controller),
                  child: const Text('Use last-known location'),
                ),
                if (loc != null)
                  TextButton(
                    onPressed: controller.isCapturingLocation
                        ? null
                        : controller.clearLocation,
                    child: const Text('Remove location'),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _confirmLastKnown(
    BuildContext context,
    ReportEmergencyController controller,
  ) async {
    final location = await controller.loadLastKnownLocation();
    if (!context.mounted || location == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Confirm last-known location'),
        content: Text(
          '${location.latitude.toStringAsFixed(5)}, ${location.longitude.toStringAsFixed(5)}'
          '\nCaptured ${location.ageDescription}. This may differ from your current location.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Use this location'),
          ),
        ],
      ),
    );
    if (context.mounted && confirmed == true) {
      controller.confirmLastKnownLocation(location);
    }
  }

  void _showManualLocationDialog(
    BuildContext context,
    ReportEmergencyController controller,
  ) {
    showDialog(
      context: context,
      builder: (ctx) {
        return AlertDialog(
          title: const Text('Manual Coordinates'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: _latController,
                decoration: const InputDecoration(
                  labelText: 'Latitude (-90 to 90)',
                ),
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                  signed: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _lngController,
                decoration: const InputDecoration(
                  labelText: 'Longitude (-180 to 180)',
                ),
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                  signed: true,
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: () {
                final lat = double.tryParse(_latController.text);
                final lng = double.tryParse(_lngController.text);
                if (lat != null &&
                    lng != null &&
                    lat >= -90 &&
                    lat <= 90 &&
                    lng >= -180 &&
                    lng <= 180) {
                  controller.setManualCoordinates(lat, lng);
                  Navigator.pop(ctx);
                }
              },
              child: const Text('Save'),
            ),
          ],
        );
      },
    );
  }

  Widget _buildPhotoSection(ReportEmergencyController controller) {
    final bytes = controller.photoBytes;
    final simulated = context.read<ApiClient?>() == null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (bytes != null) ...[
          GestureDetector(
            onTap: () => showDialog<void>(
              context: context,
              builder: (context) =>
                  Dialog(child: InteractiveViewer(child: Image.memory(bytes))),
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: Image.memory(
                bytes,
                width: double.infinity,
                height: 230,
                fit: BoxFit.contain,
                semanticLabel: 'Selected emergency photograph',
                errorBuilder: (_, _, _) =>
                    const Text('Photo preview unavailable.'),
              ),
            ),
          ),
          const SizedBox(height: 6),
          Text('Attachment size · ${photoSizeInMb(bytes.length)}'),
        ],
        if (!simulated)
          const Text(
            'JPEG or PNG · Choose a photo up to 10 MB. Larger photos are resized for upload.',
          ),
        if (controller.photoLocalPath != null && simulated)
          const Text('Simulated selection'),
        if (controller.photoError case final error?)
          Text(
            error,
            style: const TextStyle(color: AppColors.severityCritical),
          ),
        Wrap(
          spacing: 8,
          children: [
            OutlinedButton.icon(
              onPressed: controller.isPickingPhoto
                  ? null
                  : () => controller.attachPhoto(),
              icon: const Icon(Icons.image_outlined),
              label: Text(bytes == null ? 'Choose photo' : 'Replace photo'),
            ),
            if (!simulated)
              OutlinedButton.icon(
                onPressed: controller.isPickingPhoto
                    ? null
                    : () => controller.attachPhoto(
                        source: ImageSource.camera,
                        capture: kIsWeb
                            ? () => captureBrowserPhoto(context)
                            : null,
                      ),
                icon: const Icon(Icons.photo_camera_outlined),
                label: const Text('Take photo'),
              ),
            if (bytes != null || controller.photoLocalPath != null)
              TextButton(
                onPressed: controller.isPickingPhoto
                    ? null
                    : controller.removePhoto,
                child: const Text('Remove photo'),
              ),
          ],
        ),
      ],
    );
  }

  Object _reportFields(ReportEmergencyController controller) => (
    controller.type,
    controller.severity,
    controller.description.trim(),
    controller.affectedPeopleCount,
    controller.hasInjuries,
    controller.isAnyoneTrapped,
    controller.additionalNotes.trim(),
    controller.location?.latitude,
    controller.location?.longitude,
    controller.location?.source,
    controller.photoBytes,
  );

  void _submit(ReportEmergencyController controller) async {
    if (_formKey.currentState?.validate() ?? false) {
      FocusScope.of(context).unfocus();
      _disarmSos();
      setState(() => _submittedFields = _reportFields(controller));
      final recorded = await controller.submitReport();
      if (!mounted) return;
      if (!recorded ||
          controller.submissionResult?.syncState ==
              SyncState.failedPermanently) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (_submissionFeedback.currentContext case final feedback?) {
            unawaited(Scrollable.ensureVisible(feedback, alignment: 0.65));
          }
        });
      }
    }
  }

  Widget _buildSuccessView(
    BuildContext context,
    ReportEmergencyController controller,
  ) {
    final result = controller.submissionResult!;
    final isAck = result.syncState == SyncState.serverAcknowledged;

    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24.0),
        child: Card(
          child: Padding(
            padding: const EdgeInsets.all(24.0),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  isAck ? Icons.cloud_done_rounded : Icons.save_rounded,
                  color: isAck
                      ? AppColors.syncAcknowledged
                      : AppColors.syncPending,
                  size: 54,
                ),
                const SizedBox(height: 16),
                Text(
                  isAck
                      ? 'Report Received by Server'
                      : 'Saved on This Device — Waiting to Sync',
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                    color: AppColors.textPrimary,
                  ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 8),
                Text(
                  isAck
                      ? 'Server assigned Incident ID: ${result.incidentId ?? "Pending"}\nStatus: Unverified citizen report awaiting official review.'
                      : 'Your device saved the report in app storage. Synchronization will retry when the connection is available.',
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppColors.textSecondary,
                    height: 1.4,
                  ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 16),
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    StatusBadge.syncState(result.syncState),
                    StatusBadge.verification(result.verificationStatus),
                  ],
                ),
                if (result.photo case final photo?) ...[
                  const SizedBox(height: 12),
                  Text(photo.label),
                  if (isAck && photo.canRetry)
                    TextButton(
                      onPressed: controller.isSubmitting
                          ? null
                          : controller.retryPhoto,
                      child: const Text('Retry photo upload'),
                    ),
                ],
                const SizedBox(height: 24),
                ElevatedButton(
                  onPressed: () {
                    controller.reset();
                    Navigator.pushReplacementNamed(context, '/my_reports');
                  },
                  child: const Text('VIEW IN MY REPORTS'),
                ),
                const SizedBox(height: 8),
                TextButton(
                  onPressed: () {
                    setState(() => _submittedFields = null);
                    controller.reset();
                    _descController.clear();
                    _affectedPeopleController.clear();
                    _extraNotesController.clear();
                  },
                  child: const Text('Submit Another Report'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

import 'dart:convert';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
import '../../core/utils/date_time_utils.dart';
import '../../data/local/protected_report_store.dart';
import '../../data/remote/api_client.dart';
import '../../data/remote/remote_emergency_repository.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../models/location_snapshot.dart';
import '../../services/location_service.dart';

class GroundReportsScreen extends StatefulWidget {
  const GroundReportsScreen({super.key, this.rejectedSubmission});
  final Map<String, dynamic>? rejectedSubmission;

  @override
  State<GroundReportsScreen> createState() => _GroundReportsScreenState();
}

class _GroundReportsScreenState extends State<GroundReportsScreen> {
  static const categories = [
    'FLOOD',
    'FIRE',
    'EARTHQUAKE',
    'LANDSLIDE',
    'ROAD_BLOCKAGE',
    'MEDICAL',
    'OTHER',
  ];
  final _description = TextEditingController();
  final _form = GlobalKey<FormState>();
  final _picker = ImagePicker();
  final _uuid = const Uuid();
  String _category = categories.first;
  String? _responseTo;
  int? _responseRevision;
  final _reportFormAnchor = GlobalKey();
  LocationSnapshot? _location;
  DateTime? _observedAt;
  final _images = <Uint8List>[];
  bool _uploading = false;
  Map<String, dynamic>? _pending;
  List<dynamic>? _reports;
  String? _message;
  String? _loadError;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    final prior = widget.rejectedSubmission;
    if (prior != null) {
      _description.text = prior['description'] as String;
      _category = prior['type'] as String;
      _responseTo = prior['responseToId'] as String?;
      _responseRevision = prior['responseToRevision'] as int?;
      final photos =
          prior['imagesBase64'] ??
          [if (prior['imageBase64'] != null) prior['imageBase64']];
      for (final photo in photos as List) {
        _images.add(base64Decode(photo as String));
      }
      _observedAt = DateTime.tryParse(
        prior['observedAt'] as String? ?? '',
      )?.toLocal();
      final fix = prior['location'];
      if (fix is Map) {
        _location = LocationSnapshot(
          latitude: (fix['latitude'] as num).toDouble(),
          longitude: (fix['longitude'] as num).toDouble(),
          accuracyMeters: (fix['accuracyMeters'] as num?)?.toDouble(),
          capturedAt: DateTime.parse(fix['capturedAt'] as String),
        );
      }
    }
    _load();
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      _recoverImage();
    }
  }

  @override
  void dispose() {
    _description.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final result = await context.read<ApiClient>().get(
        '/api/v1/ground-reports',
      );
      final items = (result['data'] as Map?)?['items'];
      if (result['success'] != true || items is! List) {
        throw const FormatException('Invalid ground report list');
      }
      if (mounted) {
        setState(() {
          _reports = items;
          _loadError = null;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _loadError = 'Ground report history is unavailable.');
      }
    }
  }

  Future<void> _recoverImage() async {
    try {
      final recovered = await _picker.retrieveLostData();
      if (recovered.exception case final error?) throw error;
      final files = recovered.files;
      if (files != null) {
        for (final file in files) {
          if (_images.length == 5) break;
          await _readImage(file);
        }
      }
    } catch (_) {
      if (mounted) {
        setState(() => _message = 'The previous photo could not be restored.');
      }
    }
  }

  Future<void> _readImage(XFile file) async {
    if (await file.length() > 600000) {
      throw const FormatException(
        'Choose a photograph no larger than 600,000 bytes.',
      );
    }
    final bytes = await file.readAsBytes();
    final jpeg =
        bytes.length >= 3 &&
        bytes[0] == 255 &&
        bytes[1] == 216 &&
        bytes[2] == 255;
    final png =
        bytes.length >= 8 &&
        listEquals(bytes.sublist(0, 8), const [
          137,
          80,
          78,
          71,
          13,
          10,
          26,
          10,
        ]);
    if (!jpeg && !png) {
      throw const FormatException('Choose a JPEG or PNG image.');
    }
    if (bytes.length > 600000 ||
        _images.fold<int>(bytes.length, (sum, image) => sum + image.length) >
            3000000) {
      throw const FormatException(
        'Photographs must fit within the 3,000,000-byte total and 600,000-byte per-photo limits.',
      );
    }
    final buffer = await ui.ImmutableBuffer.fromUint8List(bytes);
    try {
      final descriptor = await ui.ImageDescriptor.encoded(buffer);
      try {
        if (descriptor.width * descriptor.height > 12000000) {
          throw const FormatException(
            'Choose a photograph with at most 12,000,000 pixels.',
          );
        }
      } finally {
        descriptor.dispose();
      }
    } on FormatException {
      rethrow;
    } catch (_) {
      throw const FormatException('The photograph cannot be read.');
    } finally {
      buffer.dispose();
    }
    if (mounted && _images.length < 5) {
      setState(() => _images.add(bytes));
    }
  }

  Future<void> _pick(ImageSource source) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final remaining = 5 - _images.length;
      final List<XFile> files;
      if (source == ImageSource.gallery && remaining > 1) {
        files = await _picker.pickMultiImage(requestFullMetadata: false);
      } else {
        final file = await _picker.pickImage(
          source: source,
          requestFullMetadata: false,
        );
        files = [?file];
      }
      if (files.length > remaining) {
        throw FormatException('You can select $remaining more photographs.');
      }
      for (final file in files) {
        await _readImage(file);
      }
    } on FormatException catch (error) {
      if (mounted) setState(() => _message = error.message);
    } catch (_) {
      if (mounted) {
        setState(
          () => _message =
              'Could not open the image picker. Check device permissions.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _chooseObservationTime() async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: _observedAt ?? now,
      firstDate: DateTime(1900),
      lastDate: now,
    );
    if (!mounted || date == null) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(_observedAt ?? now),
    );
    if (!mounted || time == null) return;
    final selected = DateTime(
      date.year,
      date.month,
      date.day,
      time.hour,
      time.minute,
    );
    setState(() {
      if (selected.isAfter(DateTime.now())) {
        _message = 'Choose an observation time in the past.';
      } else {
        _observedAt = selected;
        _message = null;
      }
    });
  }

  Future<void> _locate() async {
    final service = context.read<LocationService>();
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      var permission = await service.checkPermission();
      if (permission == LocationPermissionStatus.denied ||
          permission == LocationPermissionStatus.unavailable) {
        permission = await service.requestPermission();
      }
      final fix = permission == LocationPermissionStatus.granted
          ? await service.getCurrentLocation(
              timeout: const Duration(seconds: 6),
            )
          : null;
      if (!mounted) return;
      setState(() {
        _location = fix?.isCurrent == true ? fix : null;
        if (_location == null) {
          _message =
              'Current location is unavailable. You can submit with location unavailable.';
        }
      });
    } catch (_) {
      if (mounted) setState(() => _message = 'Location capture failed.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submit() async {
    if (_busy || !(_form.currentState?.validate() ?? false)) return;
    final location = _location;
    if (_images.isEmpty && _responseTo == null && _pending == null) {
      setState(
        () => _message = 'Add at least one photograph before submitting.',
      );
      return;
    }
    final payload = _pending ??= {
      'clientSubmissionId':
          widget.rejectedSubmission?['clientSubmissionId'] ?? _uuid.v4(),
      'type': _category,
      'responseToId': ?_responseTo,
      'responseToRevision': ?(_responseTo == null ? null : _responseRevision),
      'description': _description.text,
      'observedAt': _observedAt?.toUtc().toIso8601String(),
      'location': location == null
          ? null
          : {
              'latitude': location.latitude,
              'longitude': location.longitude,
              'accuracyMeters': location.accuracyMeters,
              'capturedAt': location.capturedAt.toUtc().toIso8601String(),
            },
      'imagesBase64': _images.map(base64Encode).toList(),
    };
    setState(() {
      _busy = true;
      _uploading = true;
      _message = null;
    });
    try {
      if (context.read<ProtectedReportStore?>() != null) {
        final repo =
            context.read<EmergencyRepository>() as RemoteEmergencyRepository;
        final prior = widget.rejectedSubmission;
        if (prior != null) {
          await context.read<ProtectedReportStore>().correctGround(
            prior,
            payload,
          );
          await repo.syncPendingReports();
          if (mounted) Navigator.pop(context);
          return;
        }
        final received = await repo.submitQueuedAction('GROUND', payload);
        if (!mounted) return;
        setState(() {
          _message = received
              ? 'Submitted. The server committed the report and photographs.'
              : 'Saved on this device. Check pending submissions for upload or retry status.';
          _pending = null;
          _responseTo = null;
          _description.clear();
          _observedAt = null;
          _location = null;
          _images.clear();
        });
        if (received) await _load();
        return;
      }
      final result = await context.read<ApiClient>().postWithMetadata(
        '/api/v1/ground-reports',
        body: payload,
      );
      if (!mounted) return;
      if (RemoteEmergencyRepository.groundReceiptMatches(result, payload)) {
        setState(() {
          _message = 'Ground report received. Review status appears below.';
          _pending = null;
          _responseTo = null;
          _description.clear();
          _observedAt = null;
          _location = null;
          _images.clear();
        });
        await _load();
      } else if (result.statusCode == 409) {
        setState(
          () => _message =
              'Submission conflict. Your selected photographs are still here. Check report history before starting another report.',
        );
      } else if ([400, 413, 422].contains(result.statusCode)) {
        setState(() {
          _pending = null;
          final error = result.body?['error'];
          final detail = error is Map ? error['message'] : null;
          _message = detail is String
              ? detail
              : 'The server rejected the report. Check your description and photographs.';
        });
      } else {
        setState(
          () => _message =
              'Receipt unconfirmed. Retry this submission to reuse the same ID.',
        );
      }
    } on StorageException catch (error) {
      if (mounted) {
        setState(() {
          _pending = null;
          _message = error.message;
        });
      }
    } on AppException {
      if (mounted) {
        setState(
          () => _message =
              'Receipt unconfirmed. Retry this submission to reuse the same ID.',
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
          _uploading = false;
        });
      }
    }
  }

  Future<void> _showReward(String id) async {
    String detail;
    try {
      final response = await context.read<ApiClient>().get(
        '/api/v1/ground-reports/$id/reward',
      );
      final data = response['data'] as Map;
      final entries = data['entries'] as List;
      final reason = switch (data['reason']) {
        'RECEIVED' => 'Awaiting human verification.',
        'ELIGIBLE' => 'Eligible for review. No credit has been posted.',
        'DAILY_CAP' => 'Daily ground-credit limit reached.',
        'BEFORE_ACTIVATION' =>
          'Submitted before this reward policy took effect.',
        _ => data['reason'].toString().toLowerCase().replaceAll('_', ' '),
      };
      detail = [
        'Ground-report rewards: ${data['state'].toString().toLowerCase()}.',
        reason,
        if (entries.isEmpty) 'No posted reward transactions.',
        for (final entry in entries)
          "${entry['points']} pts · ${entry['citizenReason']} · Transaction ${entry['id']}",
      ].join('\n');
    } catch (_) {
      detail = 'Reward status unavailable. Refresh when connected.';
    }
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Ground-report reward'),
        content: Text(detail),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  String _reviewStatus(Object? status) => switch (status) {
    'VERIFIED' => 'Verified genuine',
    'CONFIRMED_FALSE' => 'Confirmed false by reviewer',
    'UNABLE_TO_VERIFY' => 'Unable to verify',
    'REJECTED' => 'Rejected',
    'NEEDS_MORE_INFORMATION' => 'Further evidence requested',
    _ => 'Pending verification',
  };

  String _assessmentStatus(Object? status) => switch (status) {
    'PROCESSING' => 'Advisory assessment in progress',
    'FAILED' => 'Advisory assessment temporarily unavailable',
    'COMPLETE' => 'Advisory assessment completed',
    _ => 'Advisory assessment queued',
  };

  @override
  Widget build(BuildContext context) {
    final canEdit = !_busy && _pending == null;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Ground reports'),
        actions: [
          IconButton(
            tooltip: 'Refresh ground report history',
            onPressed: _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const Text(
              'Share an observation for human review. Use the emergency report or SOS action when you need emergency assistance.',
            ),
            const SizedBox(height: 12),
            if (kIsWeb)
              const Text(
                'Web submissions need a connection. Keep this page open until you receive a receipt.',
              ),
            DropdownButtonFormField<String>(
              key: ValueKey(_responseTo),
              initialValue: _category,
              decoration: const InputDecoration(labelText: 'Disaster category'),
              items: [
                for (final item in categories)
                  DropdownMenuItem(
                    value: item,
                    child: Text(item.replaceAll('_', ' ')),
                  ),
              ],
              onChanged: canEdit && _responseTo == null
                  ? (value) => setState(() => _category = value!)
                  : null,
            ),
            TextFormField(
              controller: _description,
              enabled: canEdit,
              decoration: const InputDecoration(
                labelText: 'What did you observe?',
              ),
              maxLines: 4,
              maxLength: 2000,
              buildCounter:
                  (
                    context, {
                    required currentLength,
                    required isFocused,
                    required maxLength,
                  }) => Text(
                    '${2000 - _description.text.runes.length} characters remaining',
                  ),
              validator: (value) => (value?.runes.length ?? 0) > 2000
                  ? 'Enter at most 2000 characters.'
                  : (value?.trim().runes.length ?? 0) < 10
                  ? 'Enter at least 10 characters.'
                  : null,
            ),
            Wrap(
              spacing: 8,
              children: [
                OutlinedButton(
                  onPressed:
                      canEdit &&
                          _images.length < 5 &&
                          !kIsWeb &&
                          [
                            TargetPlatform.android,
                            TargetPlatform.iOS,
                          ].contains(defaultTargetPlatform)
                      ? () => _pick(ImageSource.camera)
                      : null,
                  child: const Text('Take photo'),
                ),
                OutlinedButton(
                  onPressed: canEdit && _images.length < 5
                      ? () => _pick(ImageSource.gallery)
                      : null,
                  child: const Text('Choose photographs'),
                ),
                OutlinedButton(
                  onPressed: canEdit ? _locate : null,
                  child: const Text('Use current location'),
                ),
              ],
            ),
            ListTile(
              title: Text(
                _observedAt == null
                    ? 'Observation time unavailable'
                    : 'Observed ${MaterialLocalizations.of(context).formatMediumDate(_observedAt!)} · ${TimeOfDay.fromDateTime(_observedAt!).format(context)}',
              ),
              onTap: canEdit ? _chooseObservationTime : null,
              trailing: _observedAt == null
                  ? TextButton(
                      onPressed: canEdit ? _chooseObservationTime : null,
                      child: const Text('Set time'),
                    )
                  : IconButton(
                      tooltip: 'Remove observation time',
                      onPressed: canEdit
                          ? () => setState(() => _observedAt = null)
                          : null,
                      icon: const Icon(Icons.close),
                    ),
            ),
            Text(
              _location == null
                  ? 'Location unavailable'
                  : 'GPS location captured',
            ),
            Text(
              '${_images.length}/5 photographs · ${_uploading ? 'Uploading' : 'Draft'}',
            ),
            if (_images.length == 5)
              const Text(
                'Photo limit reached. Remove a photograph to select another.',
              ),
            if (_responseTo != null)
              const Text(
                'Leave photos empty for a text-only clarification, or select the complete replacement set.',
              ),
            for (final (index, image) in _images.indexed)
              ListTile(
                leading: Image.memory(
                  image,
                  width: 48,
                  height: 48,
                  fit: BoxFit.cover,
                  errorBuilder: (_, _, _) => const Icon(Icons.broken_image),
                ),
                title: Text('Photograph ${index + 1}'),
                onTap: () => showDialog<void>(
                  context: context,
                  builder: (context) => Dialog(
                    child: InteractiveViewer(child: Image.memory(image)),
                  ),
                ),
                trailing: IconButton(
                  tooltip: 'Remove photograph ${index + 1}',
                  onPressed: canEdit
                      ? () => setState(() => _images.removeAt(index))
                      : null,
                  icon: const Icon(Icons.close),
                ),
              ),
            if (_responseTo != null)
              ListTile(
                title: const Text('Responding to an evidence request'),
                trailing: TextButton(
                  onPressed: _pending != null || _busy
                      ? null
                      : () => setState(() => _responseTo = null),
                  child: const Text('Remove link'),
                ),
              ),
            if (_busy) const LinearProgressIndicator(),
            if (_message case final message?)
              Semantics(liveRegion: true, child: Text(message)),
            FilledButton(
              key: _reportFormAnchor,
              onPressed: _busy ? null : _submit,
              child: Text(
                _pending == null
                    ? 'Submit observation'
                    : 'Retry same submission',
              ),
            ),
            const SizedBox(height: 16),
            Text(
              'Your ground reports',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            if (_loadError case final error?) Text(error),
            if (_loadError == null && _reports == null)
              const LinearProgressIndicator(),
            if (_loadError == null && _reports?.isEmpty == true)
              const Text('No ground reports submitted.'),
            for (final report in _reports ?? const [])
              if (report is Map)
                ListTile(
                  title: Text(
                    report['description']?.toString() ?? 'Ground report',
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                  trailing:
                      report['status'] == 'NEEDS_MORE_INFORMATION' &&
                          report['id'] is String &&
                          report['revision'] is int &&
                          categories.contains(report['type'])
                      ? TextButton(
                          onPressed: _busy || _pending != null
                              ? null
                              : () {
                                  setState(() {
                                    _responseTo = report['id'] as String;
                                    _responseRevision =
                                        report['revision'] as int;
                                    _category = report['type'] as String;
                                  });
                                  final target =
                                      _reportFormAnchor.currentContext;
                                  if (target != null) {
                                    Scrollable.ensureVisible(target);
                                  }
                                },
                          child: const Text('Add evidence'),
                        )
                      : null,
                  onTap: () => _showReward(report['id'] as String),
                  subtitle: Text(
                    [
                      '${_reviewStatus(report['status'])} · ${_assessmentStatus(report['assessmentState'])} · ${DateTimeUtils.formatForDisplay(DateTime.tryParse(report['createdAt']?.toString() ?? ''))}',
                      if (report['reviews'] case [
                        final Map review,
                      ] when review['citizenReason'] is String)
                        review['citizenReason'] as String,
                      'Report ${report['id']} · View reward status',
                    ].join('\n'),
                  ),
                ),
          ],
        ),
      ),
    );
  }
}

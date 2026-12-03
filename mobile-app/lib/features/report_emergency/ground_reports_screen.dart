import 'dart:async';
import 'ground_penalty_notice.dart';
import 'ground_report_photos.dart';
import 'dart:convert';

import '../../core/widgets/citizen_scaffold.dart';
import '../../core/widgets/browser_photo_capture.dart';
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
import '../../services/photo_service.dart';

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
  String? _locationNotice;
  Map<String, dynamic>? _pending;
  List<dynamic>? _reports;
  String? _message;
  String? _loadError;
  bool _busy = false;
  Timer? _historyRefresh;
  int _historyRequest = 0;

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
    _historyRefresh = Timer.periodic(const Duration(seconds: 10), (_) {
      if (mounted &&
          !_busy &&
          ModalRoute.isCurrentOf(context) != false &&
          WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed) {
        unawaited(_load());
      }
    });
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      _recoverImage();
    }
  }

  @override
  void dispose() {
    _historyRefresh?.cancel();
    _description.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final request = ++_historyRequest;
    try {
      final result = await context.read<ApiClient>().get(
        '/api/v1/ground-reports',
      );
      final items = (result['data'] as Map?)?['items'];
      if (result['success'] != true || items is! List) {
        throw const FormatException('Invalid ground report list');
      }
      if (mounted && request == _historyRequest) {
        setState(() {
          _reports = items;
          _loadError = null;
        });
      }
    } catch (_) {
      if (mounted && request == _historyRequest) {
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
    final bytes = await readReportPhoto(file);
    if (_images.fold<int>(bytes.length, (sum, image) => sum + image.length) >
        3000000) {
      throw const FormatException(
        'Photographs must fit within the 3,000,000-byte total.',
      );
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
      } else if (kIsWeb && source == ImageSource.camera) {
        files = [?(await openBrowserCamera(context))];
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
    if (_busy) return;
    final service = context.read<LocationService>();
    setState(() {
      _busy = true;
      _locationNotice = null;
    });
    try {
      var permission = await service.checkPermission();
      if (permission == LocationPermissionStatus.denied ||
          permission == LocationPermissionStatus.unavailable) {
        permission = await service.requestPermission();
      }
      if (!mounted) return;
      if (permission != LocationPermissionStatus.granted) {
        setState(
          () => _locationNotice = switch (permission) {
            LocationPermissionStatus.denied ||
            LocationPermissionStatus.permanentlyDenied =>
              kIsWeb
                  ? 'Allow location in your browser’s site settings, then try again.'
                  : 'Allow location in your device settings, then try again.',
            LocationPermissionStatus.servicesDisabled =>
              'Turn on device location, then try again.',
            LocationPermissionStatus.timeout =>
              'The location request timed out. Try again or submit without location.',
            _ =>
              'Device location is unavailable. You can submit without location.',
          },
        );
        return;
      }
      final fix = await service.getCurrentLocation(
        timeout: const Duration(seconds: 15),
      );
      if (!mounted) return;
      final age = fix == null
          ? null
          : DateTime.now().difference(fix.capturedAt);
      setState(() {
        if (fix != null &&
            fix.isCurrent &&
            fix.source == LocationSource.gps &&
            age != null &&
            age >= const Duration(seconds: -5) &&
            age <= const Duration(minutes: 2) &&
            (fix.accuracyMeters ?? 0) <= 10000) {
          _location = fix;
        } else {
          _locationNotice =
              'No current device location was returned. Try again or submit without location.';
        }
      });
    } catch (_) {
      if (mounted) {
        setState(
          () => _locationNotice =
              'Location capture failed. Try again or submit without location.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _showPhotos(String id) {
    final api = context.read<ApiClient>();
    Navigator.push<void>(
      context,
      MaterialPageRoute(
        builder: (_) => GroundReportPhotos(api: api, id: id),
      ),
    );
  }

  Widget _section(String title, IconData icon, List<Widget> children) => Card(
    margin: EdgeInsets.zero,
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(icon),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  title,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
              ),
            ],
          ),
          for (final child in children) ...[const SizedBox(height: 12), child],
        ],
      ),
    ),
  );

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
          _locationNotice = null;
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
          _message =
              'Ground report received. View saved photographs in Your ground reports.';
          _pending = null;
          _responseTo = null;
          _description.clear();
          _observedAt = null;
          _location = null;
          _locationNotice = null;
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
            onPressed: () {
              Navigator.pop(ctx);
              final api = context.read<ApiClient>();
              showDialog<void>(
                context: context,
                builder: (_) => GroundPenaltyNotice(api: api, reportId: id),
              );
            },
            child: const Text('Penalty and appeal'),
          ),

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

  String? _modelAdvisory(Object? label) => switch (label) {
    'CORRECT' => 'Model advisory · Evidence appears consistent.',
    'FAKE' =>
      'Model advisory · Evidence may be inconsistent. A reviewer makes the decision.',
    'UNCERTAIN' => 'Model advisory · Evidence is uncertain.',
    _ => null,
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
    return CitizenScaffold(
      appBar: CitizenAppBar(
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
          padding: CitizenScaffold.pageInsets,
          children: [
            const Card(
              margin: EdgeInsets.zero,
              color: Color(0xFFE6F0FF),
              child: ListTile(
                leading: Icon(Icons.assignment_outlined),
                title: Text('Report what you observed'),
                subtitle: Text(
                  'Observations go to human review. Use Emergency or SOS if you need immediate assistance.',
                ),
              ),
            ),
            const SizedBox(height: 14),
            _section('Observation', Icons.notes_rounded, [
              DropdownButtonFormField<String>(
                key: ValueKey(_responseTo),
                initialValue: _category,
                decoration: const InputDecoration(
                  labelText: 'Disaster category',
                ),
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
            ]),
            const SizedBox(height: 14),
            _section('Time and location', Icons.location_on_outlined, [
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(
                  _observedAt == null
                      ? 'Observation time unavailable'
                      : 'Observed ${DateTimeUtils.formatForDisplay(_observedAt)}',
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
              if (_location case final fix?)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('GPS location captured'),
                  subtitle: Text(
                    '${fix.latitude.toStringAsFixed(5)}, ${fix.longitude.toStringAsFixed(5)} · ${DateTimeUtils.formatForDisplay(fix.capturedAt)}',
                  ),
                  trailing: IconButton(
                    onPressed: canEdit
                        ? () => setState(() => _location = null)
                        : null,
                    icon: const Icon(Icons.close),
                    tooltip: 'Remove captured location',
                  ),
                )
              else
                const Text('Location unavailable'),
              if (_locationNotice case final message?)
                Semantics(liveRegion: true, child: Text(message)),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: OutlinedButton.icon(
                  onPressed: canEdit ? _locate : null,
                  icon: const Icon(Icons.my_location_rounded),
                  label: Text(
                    _location == null
                        ? 'Use current location'
                        : 'Update location',
                  ),
                ),
              ),
            ]),
            const SizedBox(height: 14),
            _section('Photo evidence', Icons.photo_library_outlined, [
              Text(
                '${_images.length}/5 photographs · ${_uploading ? 'Uploading' : 'Draft'}',
              ),
              const Text(
                'Selected photos stay in this draft until you submit. Saved previews appear in your report history.',
              ),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  OutlinedButton.icon(
                    onPressed:
                        canEdit &&
                            _images.length < 5 &&
                            (kIsWeb ||
                                [
                                  TargetPlatform.android,
                                  TargetPlatform.iOS,
                                ].contains(defaultTargetPlatform))
                        ? () => _pick(ImageSource.camera)
                        : null,
                    icon: const Icon(Icons.photo_camera_outlined),
                    label: const Text('Take photo'),
                  ),
                  OutlinedButton.icon(
                    onPressed: canEdit && _images.length < 5
                        ? () => _pick(ImageSource.gallery)
                        : null,
                    icon: const Icon(Icons.image_outlined),
                    label: const Text('Choose photographs'),
                  ),
                ],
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
                  contentPadding: EdgeInsets.zero,
                  leading: Image.memory(
                    image,
                    width: 58,
                    height: 50,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => const Icon(Icons.broken_image),
                  ),
                  title: Text('Photograph ${index + 1}'),
                  subtitle: Text(photoSizeInMb(image.length)),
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
            ]),
            const SizedBox(height: 14),
            if (kIsWeb)
              const Text(
                'Web submissions need a connection. Keep this page open until you receive a receipt.',
              ),
            const SizedBox(height: 8),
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
                Card(
                  margin: const EdgeInsets.only(top: 10),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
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
                            [
                              '${_reviewStatus(report['status'])} · ${_assessmentStatus(report['assessmentState'])} · ${DateTimeUtils.formatForDisplay(DateTime.tryParse(report['createdAt']?.toString() ?? ''))}',
                              ?_modelAdvisory(report['advisory']),
                            ].join('\n'),
                            if (report['reviews'] case [
                              final Map review,
                            ] when review['citizenReason'] is String)
                              review['citizenReason'] as String,
                            'Report ${report['id']} · View reward status',
                          ].join('\n'),
                        ),
                      ),
                      if (report['id'] case final String id)
                        Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: Padding(
                            padding: const EdgeInsets.fromLTRB(12, 0, 12, 6),
                            child: TextButton.icon(
                              onPressed: () => _showPhotos(id),
                              icon: const Icon(Icons.photo_outlined),
                              label: const Text('View saved photographs'),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
          ],
        ),
      ),
    );
  }
}

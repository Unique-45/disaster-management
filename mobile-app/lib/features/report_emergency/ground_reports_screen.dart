import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
import '../../core/utils/date_time_utils.dart';
import '../../data/remote/api_client.dart';
import '../../models/location_snapshot.dart';
import '../../services/location_service.dart';

class GroundReportsScreen extends StatefulWidget {
  const GroundReportsScreen({super.key});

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
  LocationSnapshot? _location;
  Uint8List? _image;
  Map<String, dynamic>? _pending;
  List<dynamic>? _reports;
  String? _message;
  String? _loadError;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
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
      final files = recovered.files;
      if (files != null && files.isNotEmpty) await _readImage(files.first);
    } catch (_) {
      if (mounted) {
        setState(() => _message = 'The previous photo could not be restored.');
      }
    }
  }

  Future<void> _readImage(XFile file) async {
    if (await file.length() > 600000) {
      throw const FormatException('Choose an image no larger than 600 KB.');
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
    if (mounted) setState(() => _image = bytes);
  }

  Future<void> _pick(ImageSource source) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final file = await _picker.pickImage(
        source: source,
        maxWidth: 1280,
        maxHeight: 1280,
        imageQuality: 75,
        requestFullMetadata: false,
      );
      if (file != null) await _readImage(file);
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
    final image = _image;
    final payload = _pending ??= {
      'clientSubmissionId': _uuid.v4(),
      'type': _category,
      'description': _description.text.trim(),
      'observedAt': DateTime.now().toUtc().toIso8601String(),
      'location': location == null
          ? null
          : {
              'latitude': location.latitude,
              'longitude': location.longitude,
              'accuracyMeters': location.accuracyMeters,
              'capturedAt': location.capturedAt.toUtc().toIso8601String(),
            },
      'imageBase64': image == null ? null : base64Encode(image),
    };
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final result = await context.read<ApiClient>().postWithMetadata(
        '/api/v1/ground-reports',
        body: payload,
      );
      if (!mounted) return;
      final data = result.body?['data'];
      if (result.isSuccessful &&
          result.hasConsistentRequestId &&
          result.requestId != null &&
          result.body?['success'] == true &&
          data is Map &&
          data['committed'] == true &&
          data['clientSubmissionId'] == payload['clientSubmissionId'] &&
          data['id'] is String) {
        setState(() {
          _message = 'Ground report received. Review status appears below.';
          _pending = null;
          _description.clear();
          _location = null;
          _image = null;
        });
        await _load();
      } else if (!result.isSuccessful &&
          result.statusCode >= 400 &&
          result.statusCode < 500) {
        setState(() {
          _pending = null;
          _message = result.statusCode == 429
              ? 'Submission limit reached. Try again later.'
              : 'The server rejected the report. Check your details, image, and sign-in.';
        });
      } else {
        setState(
          () => _message =
              'Receipt unconfirmed. Retry this submission to reuse the same ID.',
        );
      }
    } on AppException {
      if (mounted) {
        setState(
          () => _message =
              'Receipt unconfirmed. Retry this submission to reuse the same ID.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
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
    'PROCESSING' => 'Text assessment in progress',
    'FAILED' => 'Text assessment temporarily unavailable',
    'COMPLETE' => 'Text assessment completed',
    _ => 'Text assessment queued',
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
            DropdownButtonFormField<String>(
              initialValue: _category,
              decoration: const InputDecoration(labelText: 'Disaster category'),
              items: [
                for (final item in categories)
                  DropdownMenuItem(
                    value: item,
                    child: Text(item.replaceAll('_', ' ')),
                  ),
              ],
              onChanged: canEdit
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
              validator: (value) => (value?.trim().length ?? 0) < 10
                  ? 'Enter at least 10 characters.'
                  : null,
            ),
            Wrap(
              spacing: 8,
              children: [
                OutlinedButton(
                  onPressed: canEdit ? () => _pick(ImageSource.camera) : null,
                  child: const Text('Take photo'),
                ),
                OutlinedButton(
                  onPressed: canEdit ? () => _pick(ImageSource.gallery) : null,
                  child: const Text('Choose photo'),
                ),
                OutlinedButton(
                  onPressed: canEdit ? _locate : null,
                  child: const Text('Use current location'),
                ),
              ],
            ),
            Text(
              _location == null
                  ? 'Location unavailable'
                  : 'GPS location captured',
            ),
            if (_image case final image?)
              ListTile(
                leading: Image.memory(
                  image,
                  width: 48,
                  height: 48,
                  fit: BoxFit.cover,
                  errorBuilder: (_, _, _) => const Icon(Icons.broken_image),
                ),
                title: const Text('Image selected for human review'),
                trailing: IconButton(
                  tooltip: 'Remove image',
                  onPressed: canEdit
                      ? () => setState(() => _image = null)
                      : null,
                  icon: const Icon(Icons.close),
                ),
              ),
            if (_busy) const LinearProgressIndicator(),
            if (_message case final message?)
              Semantics(liveRegion: true, child: Text(message)),
            FilledButton(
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
                  subtitle: Text([
                    '${_reviewStatus(report['status'])} · ${_assessmentStatus(report['assessmentState'])} · ${DateTimeUtils.formatForDisplay(DateTime.tryParse(report['createdAt']?.toString() ?? ''))}',
                    if (report['reviews'] case [final Map review] when review['citizenReason'] is String)
                      review['citizenReason'] as String,
                    'Report ${report['id']} · Ground-report points disabled',
                  ].join('\n')),
                ),
          ],
        ),
      ),
    );
  }
}

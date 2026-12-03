import 'dart:convert';

import '../../core/widgets/citizen_scaffold.dart';
import 'package:file_selector/file_selector.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
import '../../data/local/protected_report_store.dart';
import '../../data/remote/api_client.dart';
import '../../models/location_snapshot.dart';
import '../../services/location_service.dart';

const _endpoint = '/api/v1/private-cases';
String _label(Object? value) =>
    (value?.toString() ?? '').replaceAll('_', ' ').toLowerCase();

class PrivateCasesScreen extends StatefulWidget {
  const PrivateCasesScreen({
    super.key,
    required this.compensation,
    this.initialCaseId,
  });

  final bool compensation;
  final String? initialCaseId;

  @override
  State<PrivateCasesScreen> createState() => _PrivateCasesScreenState();
}

class _PrivateCasesScreenState extends State<PrivateCasesScreen> {
  String get kind => widget.compensation ? 'COMPENSATION' : 'MISSING_PERSON';
  ApiClient get api => context.read<ApiClient>();
  List<dynamic> records = [];
  String? nextCursor;
  List<dynamic> submittedSightings = [];
  Map<String, dynamic>? policy;
  Map<String, dynamic>? detail;
  bool busy = false;
  String? message;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        run(() async {
          final id = widget.initialCaseId;
          if (id != null) await open(id);
          if (mounted) await load();
        });
      }
    });
  }

  Future<void> run(Future<void> Function() work) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await work();
    } on AppException catch (error) {
      if (mounted) message = error.message;
    } catch (_) {
      if (mounted) message = 'Private case information is unavailable.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> load() async {
    policy =
        (await api.get('$_endpoint/policy'))['data'] as Map<String, dynamic>;
    if (!mounted) return;
    await loadCases();
    if (!widget.compensation && mounted) {
      submittedSightings =
          (await api.get('$_endpoint/sightings'))['data']['items'] as List;
    }
  }

  Future<void> loadCases({String? cursor}) async {
    final response = await api.get(
      _endpoint,
      queryParams: {'kind': kind, 'cursor': ?cursor},
    );
    final page = response['data'] as Map;
    final items = page['items'] as List;
    if (cursor == null) {
      records = items;
    } else {
      records = {
        for (final record in [...records, ...items]) record['id']: record,
      }.values.toList();
    }
    nextCursor = page['nextCursor'] as String?;
  }

  Future<void> open(String id) async {
    final data =
        (await api.get('$_endpoint/$id'))['data'] as Map<String, dynamic>;
    if (data['id'] != id || data['kind'] != kind) {
      throw const FormatException('Case identity mismatch');
    }
    detail = data;
  }

  Future<void> create({bool sighting = false}) async {
    final client = api;
    final locationService = context.read<LocationService?>();
    final draftStore = widget.compensation
        ? context.read<ProtectedReportStore?>()
        : null;
    final result = await Navigator.push<Map<String, dynamic>>(
      context,
      MaterialPageRoute(
        builder: (_) => _Intake(
          api: client,
          locationService: locationService,
          kind: kind,
          sighting: sighting,
          policy: policy,
          draftStore: draftStore,
        ),
      ),
    );
    if (result == null || !mounted) return;
    await run(() async {
      if (sighting) {
        await load();
        message =
            'Sighting received · ${result['id']} · ${_label(result['status'])}';
      } else {
        await open(result['id'] as String);
        if (mounted) await load();
        message = 'Submitted · ${result['reference']}';
      }
    });
  }

  Future<void> update({String? action, bool upload = false}) async {
    final client = api;
    final record = detail!;
    final done = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) => _CaseUpdate(
          api: client,
          record: record,
          action: action,
          upload: upload,
          documents:
              widget.compensation &&
                  policy?['version'] == record['policyVersion']
              ? ((policy?['scheme'] as Map?)?['documents'] as List? ?? [])
              : const [],
        ),
      ),
    );
    if (done == true && mounted) {
      await run(() async {
        await open(record['id'] as String);
        if (mounted) await load();
      });
    }
  }

  Future<void> readFile(Map file) async {
    final result = await api.get(
      '$_endpoint/${detail!['id']}/evidence/${file['id']}',
    );
    if (!mounted) return;
    final document = result['data'] as Map;
    final extraction = document['extraction'] as Map?;
    await showDialog<void>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Protected evidence'),
        content: SingleChildScrollView(
          child: extraction != null
              ? Text(
                  'Extracted text requires independent review.\n'
                  'Quality: ${_label(extraction['quality'])}\n'
                  'Source SHA-256: ${extraction['sourceSha256']}\n\n'
                  '${(extraction['pages'] as List).join('\n\n')}',
                )
              : document['mediaType'] == 'image/jpeg'
              ? Image.memory(base64Decode(document['content'] as String))
              : Text(document['content'] as String),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final record = detail;
    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: Text(
          widget.compensation ? 'Damage compensation' : 'Missing persons',
        ),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: busy
                ? null
                : () => run(() async {
                    await load();
                    if (record != null && mounted) {
                      await open(record['id'] as String);
                    }
                  }),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: ListView(
        padding: CitizenScaffold.pageInsets,
        children: [
          if (busy) const LinearProgressIndicator(),
          if (message != null) Text(message!),
          if (record == null) ...[
            FilledButton(
              onPressed:
                  busy ||
                      (policy == null &&
                          (!widget.compensation ||
                              context.read<ProtectedReportStore?>() == null))
                  ? null
                  : create,
              child: Text(
                widget.compensation
                    ? policy == null
                          ? 'Open saved application'
                          : 'Start application'
                    : 'Report a missing person',
              ),
            ),
            if (!widget.compensation)
              OutlinedButton(
                onPressed: busy || policy == null
                    ? null
                    : () => create(sighting: true),
                child: const Text('Submit a sighting'),
              ),
            if (policy != null && records.isEmpty)
              const Text('No cases submitted.'),
            for (final item in records)
              ListTile(
                title: Text(item['reference'] as String),
                subtitle: Text(_label(item['status'])),
                onTap: busy
                    ? null
                    : () => run(() => open(item['id'] as String)),
              ),
            if (nextCursor != null)
              TextButton(
                onPressed: busy
                    ? null
                    : () => run(() => loadCases(cursor: nextCursor)),
                child: const Text('Older cases'),
              ),
            if (submittedSightings.isNotEmpty)
              const Text('Submitted sightings'),
            for (final sighting in submittedSightings)
              ListTile(
                title: Text(_label(sighting['status'])),
                subtitle: Text(sighting['id'] as String),
              ),
          ] else ...[
            TextButton(
              onPressed: busy ? null : () => setState(() => detail = null),
              child: const Text('Back to cases'),
            ),
            Text(
              record['reference'] as String,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            Text(_label(record['status'])),
            if (record['approvedMinor'] != null)
              Text(
                'Authorized amount: ${record['approvedMinor']} minor units (${record['currency']})',
              ),
            if (record['status'] == 'PAYMENT_PROCESSING')
              const Text('Processing recorded. Settlement is unverified.'),
            if (record['settlement'] case final Map settlement)
              Text(
                'Settlement verified · ${settlement['source']} · ${settlement['reference']} · ${settlement['settledAt']}',
              ),
            if (record['purgedAt'] == null &&
                ![
                  'CLOSED',
                  'PAYMENT_PROCESSING',
                  'PAID',
                  'REUNITED',
                ].contains(record['status']))
              OutlinedButton(
                onPressed: busy ? null : () => update(upload: true),
                child: const Text(
                  'Add a photograph or supporting document text',
                ),
              ),
            for (final action in (record['actions'] as List))
              OutlinedButton(
                onPressed: busy
                    ? null
                    : () => update(action: action['name'] as String),
                child: Text(_label(action['name'])),
              ),
            if ((record['files'] as List).isNotEmpty) const Text('Evidence'),
            for (final file in (record['files'] as List))
              ListTile(
                title: Text('${_label(file['category'])} ${file['version']}'),
                onTap: busy ? null : () => run(() => readFile(file as Map)),
              ),
            if ((record['sightings'] as List).isNotEmpty)
              const Text('My sightings'),
            for (final sighting in (record['sightings'] as List))
              ListTile(
                title: Text(_label(sighting['status'])),
                subtitle: Text(sighting['createdAt'] as String),
              ),
            const Text('Case history'),
            for (final change in (record['changes'] as List))
              ListTile(
                title: Text(
                  '${_label(change['action'])} · ${_label(change['status'])}',
                ),
                subtitle: Text(
                  [
                    change['createdAt'],
                    if (change['reason'] != null) change['reason'],
                    if (change['requestedDocumentKeys'] case final List keys)
                      keys
                          .map((key) {
                            final documents =
                                (record['schemeDocuments'] as List?) ?? [];
                            for (final document in documents) {
                              if (document['key'] == key) {
                                return document['label'];
                              }
                            }
                            return key;
                          })
                          .join(', '),
                  ].join('\n'),
                ),
              ),
          ],
        ],
      ),
    );
  }
}

class _Intake extends StatefulWidget {
  const _Intake({
    required this.api,
    required this.locationService,
    required this.kind,
    required this.policy,
    required this.sighting,
    required this.draftStore,
  });
  final ApiClient api;
  final LocationService? locationService;
  final String kind;
  final Map<String, dynamic>? policy;
  final bool sighting;
  final ProtectedReportStore? draftStore;

  @override
  State<_Intake> createState() => _IntakeState();
}

class _IntakeState extends State<_Intake> {
  final form = GlobalKey<FormState>();
  final controllers = <String, TextEditingController>{};
  String requestId = const Uuid().v4();
  Map<String, dynamic>? pending;
  String? photo;
  LocationSnapshot? deviceLocation;
  String? category;
  String? message;
  bool declared = false;
  bool locationAuthorized = false;
  bool vulnerable = false;
  bool busy = false;
  bool attempted = false;
  bool restoring = false;
  bool draftAvailable = false;
  bool draftUnreadable = false;
  bool policyUnavailable = false;
  Map<String, dynamic>? savedPolicy;
  Map<String, dynamic>? get policy => widget.policy ?? savedPolicy;
  bool get missing => widget.kind == 'MISSING_PERSON' && !widget.sighting;
  Iterable<Map> get schemeFields =>
      (((policy?['scheme'] as Map?)?['fields'] as List?) ?? [])
          .whereType<Map>();

  static const common = {
    'locationLabel': 'Last-known, sighting or property location',
    'latitude': 'Latitude',
    'longitude': 'Longitude',
  };
  static const person = {
    'name': 'Missing person’s name',
    'age': 'Age or approximate age',
    'gender': 'Gender (optional)',
    'physicalDescription': 'Physical description',
    'clothing': 'Last known clothing',
    'distinguishingMarks': 'Distinguishing marks (optional)',
    'lastSeenAt': 'Last seen date and time (ISO 8601 with offset)',
    'circumstances': 'Circumstances',
    'reporterContact': 'Reporter or authorized contact',
    'relationship': 'Relationship',
    'incidentContext': 'Related incident details (optional)',
  };
  static const compensation = {
    'applicantName': 'Applicant name',
    'applicantContact': 'Applicant contact',
    'propertyReference': 'Property or asset reference',
    'propertyDetails': 'Property or asset details',
    'disasterType': 'Disaster type',
    'incidentReference': 'Incident or disaster reference',
    'description': 'Description of damage',
    'estimateMinor': 'Estimated loss in minor units (optional)',
  };
  static const sighting = {
    'reference': 'Missing-person case reference (optional)',
    'description': 'What you observed',
    'seenAt': 'Sighting date and time (ISO 8601 with offset)',
  };
  Map<String, String> get inputs => {
    ...(widget.sighting
        ? sighting
        : missing
        ? person
        : compensation),
    if (!missing && !widget.sighting)
      for (final field in schemeFields)
        'scheme_${field['key']}':
            '${field['label']}${field['required'] == true ? '' : ' (optional)'}',
    ...common,
  };

  @override
  void initState() {
    super.initState();
    if (widget.draftStore != null) {
      restoring = true;
      restoreDraft();
    }
  }

  Future<void> restoreDraft() async {
    try {
      final draft = await widget.draftStore!.compensationDraft();
      if (!mounted) return;
      if (draft == null) {
        policyUnavailable = widget.policy == null;
        return;
      }
      savedPolicy = draft['policy'] as Map<String, dynamic>?;
      final fields = (draft['fields'] as Map).cast<String, String>();
      for (final field in inputs.keys) {
        controllers.putIfAbsent(field, TextEditingController.new).text =
            fields[field] ?? '';
      }
      requestId = draft['requestId'] as String;
      photo = draft['photo'] as String?;
      category = draft['category'] as String?;
      if (policy != null &&
          !(policy!['categories'] as List).contains(category)) {
        category = null;
      }
      declared = draft['declared'] == true;
      locationAuthorized = draft['locationAuthorized'] == true;
      final fix = draft['deviceLocation'] as Map<String, dynamic>?;
      if (fix != null) deviceLocation = LocationSnapshot.fromJson(fix);
      pending = draft['pending'] as Map<String, dynamic>?;
      attempted = pending != null;
      draftAvailable = true;
      policyUnavailable = policy == null && !attempted;
      message = attempted
          ? 'Receipt unconfirmed. Retry the saved submission.'
          : 'Saved draft restored.';
    } catch (_) {
      draftUnreadable = true;
      message = 'Saved draft could not be opened. It is still on this device.';
    } finally {
      if (mounted) setState(() => restoring = false);
    }
  }

  Future<void> persistDraft({bool forSubmission = false}) async {
    await widget.draftStore!.saveCompensationDraft({
      'requestId': requestId,
      'fields': controllers.map((key, value) => MapEntry(key, value.text)),
      'photo': photo,
      'category': category,
      'declared': declared,
      'locationAuthorized': locationAuthorized,
      'deviceLocation': deviceLocation?.toJson(),
      if (policy case final Map current)
        'policy': {
          'currency': current['currency'],
          'categories': current['categories'],
          'scheme': current['scheme'],
        },
      if (forSubmission) 'pending': pending,
    });
    draftAvailable = true;
  }

  Future<void> saveDraft() async {
    setState(() => busy = true);
    try {
      await persistDraft();
      message = 'Draft saved on this device.';
    } catch (_) {
      message = 'Draft could not be saved. Keep this form open to retry.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> discardDraft() async {
    if (busy) return;
    final discard = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Discard saved draft?'),
        content: Text(
          attempted
              ? 'Check case history for a receipt before starting a new application.'
              : 'This removes the saved details and attachment from this device.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Keep draft'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Discard draft'),
          ),
        ],
      ),
    );
    if (discard != true || !mounted) return;
    setState(() => busy = true);
    try {
      await widget.draftStore!.deleteCompensationDraft();
      if (mounted) Navigator.pop(context);
    } catch (_) {
      if (mounted) message = 'Draft removal failed. Retry on this device.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  void dispose() {
    for (final controller in controllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> pick() async {
    try {
      final image = await pickEvidencePhoto();
      if (image != null && mounted) setState(() => photo = image);
    } catch (_) {
      if (mounted) {
        setState(() => message = 'Choose a JPEG or PNG at most 600 KB.');
      }
    }
  }

  Future<void> captureLocation() async {
    final service = widget.locationService;
    if (service == null) return;
    setState(() => busy = true);
    try {
      var permission = await service.checkPermission();
      if (permission == LocationPermissionStatus.denied) {
        permission = await service.requestPermission();
      }
      if (permission != LocationPermissionStatus.granted) {
        if (mounted) setState(() => message = permission.userLabel);
        return;
      }
      final point = await service.getCurrentLocation();
      if (!mounted) return;
      if (point == null ||
          !point.isCurrent ||
          !point.captureTimeKnown ||
          point.source != LocationSource.gps) {
        setState(
          () => message =
              'Current location unavailable. Enter the reported coordinates.',
        );
        return;
      }
      controllers['latitude']!.text = point.latitude.toString();
      controllers['longitude']!.text = point.longitude.toString();
      setState(() {
        deviceLocation = point;
        message = null;
      });
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> review() async {
    if (form.currentState?.validate() != true ||
        !declared ||
        !locationAuthorized ||
        (missing && photo == null) ||
        (!missing && !widget.sighting && category == null)) {
      setState(
        () => message =
            'Complete the required fields and declarations before reviewing.',
      );
      return;
    }
    final data = <String, dynamic>{
      'declaration': true,
      'locationAuthorized': true,
    };
    final schemeValues = <String, String>{};
    for (final entry in controllers.entries) {
      final value = entry.value.text.trim();
      if (value.isEmpty ||
          common.containsKey(entry.key) ||
          entry.key == 'reference') {
        continue;
      }
      if (entry.key.startsWith('scheme_')) {
        schemeValues[entry.key.substring(7)] = value;
        continue;
      }
      data[entry.key] = ['age', 'estimateMinor'].contains(entry.key)
          ? int.parse(value)
          : ['lastSeenAt', 'seenAt'].contains(entry.key)
          ? DateTime.parse(value).toUtc().toIso8601String()
          : value;
    }
    final accuracy = deviceLocation?.accuracyMeters;
    data['location'] = {
      'label': controllers['locationLabel']!.text.trim(),
      'latitude': double.parse(controllers['latitude']!.text),
      'longitude': double.parse(controllers['longitude']!.text),
      'provenance': deviceLocation == null
          ? 'REPORTED_COORDINATES'
          : 'DEVICE_GPS',
      if (deviceLocation != null) ...{
        'capturedAt': deviceLocation!.capturedAt.toUtc().toIso8601String(),
        'accuracyMeters':
            ?(accuracy != null && accuracy > 0 && accuracy <= 10000
            ? accuracy
            : null),
      },
    };
    if (missing) {
      data.addAll({'vulnerable': vulnerable, 'contactAuthorized': true});
    } else if (!widget.sighting) {
      data['category'] = category;
      if (schemeValues.isNotEmpty) data['schemeFields'] = schemeValues;
    }
    pending = {
      'requestId': requestId,
      if (widget.sighting) ...{
        if (controllers['reference']!.text.trim().isNotEmpty)
          'reference': controllers['reference']!.text.trim().toUpperCase(),
        ...data,
      } else ...{
        'kind': widget.kind,
        'details': data,
      },
      if (photo != null) 'photo': photo,
    };
    setState(() => message = null);
  }

  Future<void> submit() async {
    if (busy) return;
    setState(() {
      busy = true;
      message = null;
    });
    if (widget.draftStore != null && !attempted) {
      try {
        await persistDraft(forSubmission: true);
        attempted = true;
      } catch (_) {
        if (mounted) {
          setState(() {
            busy = false;
            message =
                'The submission could not be saved for retry. No submission was attempted.';
          });
        }
        return;
      }
    }
    try {
      final result = await widget.api.post(
        widget.sighting ? '$_endpoint/sightings' : _endpoint,
        body: pending,
      );
      final data = result['data'] as Map<String, dynamic>;
      if (result['success'] != true || data['clientRequestId'] != requestId) {
        throw const FormatException('Unmatched submission receipt');
      }
      final receipt = widget.sighting
          ? data
          : data['record'] as Map<String, dynamic>;
      if (receipt['id'] is! String ||
          (!widget.sighting &&
              (receipt['reference'] is! String ||
                  receipt['kind'] != widget.kind))) {
        throw const FormatException('Invalid case receipt');
      }
      if (widget.draftStore != null) {
        await widget.draftStore!.deleteCompensationDraft();
      }
      if (mounted) Navigator.pop(context, receipt);
    } on ValidationException catch (error) {
      message = error.message;
      if (attempted && widget.draftStore != null) {
        try {
          await persistDraft();
          attempted = false;
          pending = null;
        } catch (_) {
          message = 'Draft update failed. Retry the saved submission.';
        }
      }
    } on AppException catch (error) {
      if (mounted) message = error.message;
    } catch (_) {
      if (mounted) message = 'Receipt unavailable. Retry this submission.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  String? validate(String key, String? value) {
    final text = value?.trim() ?? '';
    if (text.isEmpty) {
      return inputs[key]!.endsWith('(optional)') ? null : 'Required';
    }
    if (key == 'age' || key == 'estimateMinor') {
      final number = int.tryParse(text);
      final maximum = key == 'age' ? 130 : 2000000000;
      if (number == null || number < 0 || number > maximum) {
        return 'Enter a number from 0 to $maximum';
      }
    }
    if (key.startsWith('scheme_')) {
      final field = schemeFields.firstWhere(
        (field) => 'scheme_${field['key']}' == key,
      );
      if (text.length > (field['maxLength'] as int)) {
        return 'Enter at most ${field['maxLength']} characters';
      }
      if (field['format'] == 'REFERENCE' &&
          !RegExp(r'^[A-Za-z0-9][A-Za-z0-9._ /-]*$').hasMatch(text)) {
        return 'Enter a valid reference';
      }
    }
    if (key == 'latitude' || key == 'longitude') {
      final number = double.tryParse(text);
      final maximum = key == 'latitude' ? 90 : 180;
      if (number == null || !number.isFinite || number.abs() > maximum) {
        return 'Enter valid coordinates';
      }
    }
    if (key == 'lastSeenAt' || key == 'seenAt') {
      final time = DateTime.tryParse(text);
      if (time == null || !time.isUtc || time.isAfter(DateTime.now())) {
        return 'Enter a past date and time with an offset';
      }
    }
    if (key == 'reference' &&
        !RegExp(r'^MP-[A-F0-9]{32}$').hasMatch(text.toUpperCase())) {
      return 'Enter the full case reference';
    }
    return null;
  }

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(
      title: Text(
        pending == null ? 'Private case submission' : 'Review submission',
      ),
    ),
    body: Form(
      key: form,
      child: ListView(
        padding: CitizenScaffold.pageInsets,
        children: [
          if (message != null) Text(message!),
          if (busy || restoring) const LinearProgressIndicator(),
          if (restoring)
            const Text('Opening protected draft…')
          else if (draftUnreadable) ...[
            TextButton(
              onPressed: busy ? null : discardDraft,
              child: const Text('Discard unreadable draft'),
            ),
          ] else if (policyUnavailable) ...[
            const Text('Connect to load the compensation application policy.'),
            if (draftAvailable)
              TextButton(
                onPressed: busy ? null : discardDraft,
                child: const Text('Discard saved draft'),
              ),
          ] else if (pending == null) ...[
            if (!missing && !widget.sighting)
              Text('Currency: ${policy!['currency']}'),
            if (!missing && !widget.sighting && policy?['scheme'] is Map)
              Text((policy!['scheme'] as Map)['label'] as String),
            for (final entry in inputs.entries)
              TextFormField(
                controller: controllers.putIfAbsent(
                  entry.key,
                  TextEditingController.new,
                ),
                decoration: InputDecoration(labelText: entry.value),
                maxLength: 1000,
                validator: (value) => validate(entry.key, value),
                onChanged: ['latitude', 'longitude'].contains(entry.key)
                    ? (_) => setState(() => deviceLocation = null)
                    : null,
              ),
            if (!missing && !widget.sighting)
              DropdownButtonFormField<String>(
                initialValue: category,
                decoration: const InputDecoration(labelText: 'Damage category'),
                items: (policy!['categories'] as List)
                    .map(
                      (item) => DropdownMenuItem(
                        value: item as String,
                        child: Text(_label(item)),
                      ),
                    )
                    .toList(),
                onChanged: (value) => setState(() => category = value),
              ),
            OutlinedButton(
              onPressed: pick,
              child: Text(
                photo == null ? 'Select JPEG or PNG' : 'Replace selected image',
              ),
            ),
            if (missing)
              CheckboxListTile(
                value: vulnerable,
                onChanged: (v) => setState(() => vulnerable = v!),
                title: const Text(
                  'Child or vulnerable person safeguards apply',
                ),
              ),
            CheckboxListTile(
              value: locationAuthorized,
              onChanged: (v) => setState(() => locationAuthorized = v!),
              title: const Text(
                'I authorize authorized case handlers to use the reported location',
              ),
            ),
            CheckboxListTile(
              value: declared,
              onChanged: (v) => setState(() => declared = v!),
              title: Text(
                missing
                    ? 'I am authorized to provide this contact and photograph and believe the report is accurate'
                    : 'I declare that the information and evidence are accurate to the best of my knowledge',
              ),
            ),
            if (widget.locationService != null)
              OutlinedButton(
                onPressed: busy || !locationAuthorized ? null : captureLocation,
                child: const Text('Use current GPS for the reported place'),
              ),
            FilledButton(
              onPressed: busy ? null : review,
              child: const Text('Review submission'),
            ),
            if (widget.draftStore != null) ...[
              OutlinedButton(
                onPressed: busy ? null : saveDraft,
                child: const Text('Save draft on this device'),
              ),
              if (draftAvailable)
                TextButton(
                  onPressed: busy ? null : discardDraft,
                  child: const Text('Discard saved draft'),
                ),
            ] else if (!missing && !widget.sighting)
              const Text(
                'Protected draft storage is unavailable on this device.',
              ),
          ] else ...[
            for (final entry in controllers.entries)
              if (entry.value.text.trim().isNotEmpty)
                ListTile(
                  title: Text(inputs[entry.key]!),
                  subtitle: Text(entry.value.text.trim()),
                ),
            if (deviceLocation != null)
              const Text('Source: current device GPS'),
            if (category != null) Text('Damage category: ${_label(category)}'),
            if (photo != null) Image.memory(base64Decode(photo!), height: 160),
            FilledButton(
              onPressed: busy ? null : submit,
              child: const Text('Submit'),
            ),
            if (!attempted)
              TextButton(
                onPressed: busy ? null : () => setState(() => pending = null),
                child: const Text('Edit details'),
              ),
            if (attempted && draftAvailable)
              TextButton(
                onPressed: busy ? null : discardDraft,
                child: const Text('Discard saved submission'),
              ),
          ],
        ],
      ),
    ),
  );
}

Future<String?> pickEvidencePhoto() async {
  final file = await ImagePicker().pickImage(
    source: ImageSource.gallery,
    maxWidth: 1280,
    imageQuality: 78,
  );
  if (file == null) return null;
  final bytes = await file.readAsBytes();
  if (bytes.length > 600000 ||
      bytes.length < 4 ||
      !(bytes[0] == 0xff && bytes[1] == 0xd8 ||
          bytes[0] == 0x89 && bytes[1] == 0x50)) {
    throw const FormatException('Unsupported image');
  }
  return base64Encode(bytes);
}

class _CaseUpdate extends StatefulWidget {
  const _CaseUpdate({
    required this.api,
    required this.record,
    required this.action,
    required this.upload,
    required this.documents,
  });
  final ApiClient api;
  final Map record;
  final String? action;
  final bool upload;
  final List<dynamic> documents;

  @override
  State<_CaseUpdate> createState() => _CaseUpdateState();
}

class _CaseUpdateState extends State<_CaseUpdate> {
  final text = TextEditingController();
  String? photo;
  String? pdf;
  String? message;
  String? documentKey;
  Map<String, dynamic>? pending;
  bool busy = false;

  bool get expectsPdf => widget.upload && widget.documents.any(
    (document) => document['key'] == documentKey && document['format'] == 'PDF',
  );

  Future<void> selectPdf() async {
    try {
      const type = XTypeGroup(
        label: 'PDF',
        extensions: ['pdf'],
        mimeTypes: ['application/pdf'],
        uniformTypeIdentifiers: ['com.adobe.pdf'],
      );
      final selected = await openFile(acceptedTypeGroups: [type]);
      if (selected == null || !mounted) return;
      if (await selected.length() > 600 * 1024) throw const FormatException();
      final bytes = await selected.readAsBytes();
      if (bytes.isEmpty || bytes.length > 600 * 1024) {
        throw const FormatException();
      }
      if (!mounted) return;
      setState(() {
        pdf = base64Encode(bytes);
        pending = null;
        message = null;
      });
    } catch (_) {
      if (mounted) setState(() => message = 'Choose a PDF at most 600 KB.');
    }
  }

  @override
  void dispose() {
    text.dispose();
    super.dispose();
  }

  Future<void> send() async {
    if ((expectsPdf && pdf == null) ||
        (!expectsPdf && photo == null && text.text.trim().isEmpty)) {
      setState(() => message = 'Provide supporting information first.');
      return;
    }
    setState(() {
      busy = true;
      message = null;
    });
    final path = '$_endpoint/${widget.record['id']}';
    final value = text.text.trim();
    final payload = pending ??= {
      'requestId': const Uuid().v4(),
      if (widget.upload) ...{
        'content': expectsPdf ? pdf : photo ?? value,
        'mediaType': expectsPdf
            ? 'application/pdf'
            : photo != null ? 'image/jpeg' : 'text/plain',
        'documentKey': ?documentKey,
      } else ...{
        'revision': widget.record['revision'],
        'action': widget.action,
        'reason': value,
      },
    };
    try {
      if (widget.upload) {
        await widget.api.post('$path/evidence', body: payload);
      } else {
        await widget.api.patch(path, body: payload);
      }
      if (mounted) Navigator.pop(context, true);
    } on AppException catch (error) {
      if (mounted) message = error.message;
    } catch (_) {
      if (mounted) message = 'Receipt unavailable. Retry this update.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(
      title: Text(widget.upload ? 'Add evidence' : _label(widget.action)),
    ),
    body: ListView(
      padding: CitizenScaffold.pageInsets,
      children: [
        if (message != null) Text(message!),
        if (widget.upload && widget.documents.isNotEmpty)
          DropdownButtonFormField<String>(
            decoration: const InputDecoration(labelText: 'Document type'),
            initialValue: documentKey,
            items: [
              const DropdownMenuItem(child: Text('General evidence')),
              for (final document in widget.documents)
                DropdownMenuItem(
                  value: document['key'] as String,
                  child: Text('${document['label']} · ${document['format']}'),
                ),
            ],
            onChanged: busy
                ? null
                : (value) => setState(() {
                    documentKey = value;
                    pdf = null;
                    pending = null;
                  }),
          ),
        if (expectsPdf)
          OutlinedButton(
            onPressed: busy ? null : selectPdf,
            child: Text(pdf == null ? 'Select PDF' : 'Replace selected PDF'),
          ),
        if (!expectsPdf) TextField(
          controller: text,
          enabled: !busy,
          maxLines: 5,
          maxLength: widget.upload ? 8192 : 1000,
          onChanged: (_) => pending = null,
          decoration: InputDecoration(
            labelText: widget.upload
                ? 'Supporting document text'
                : 'Information for the reviewer',
          ),
        ),
        if (widget.upload && !expectsPdf)
          OutlinedButton(
            onPressed: busy
                ? null
                : () async {
                    try {
                      final selected = await pickEvidencePhoto();
                      if (mounted && selected != null) {
                        setState(() {
                          photo = selected;
                          pending = null;
                        });
                      }
                    } catch (_) {
                      if (mounted) {
                        setState(
                          () =>
                              message = 'Choose a JPEG or PNG at most 600 KB.',
                        );
                      }
                    }
                  },
            child: Text(
              photo == null
                  ? 'Select JPEG or PNG scan'
                  : 'Replace selected image',
            ),
          ),
        FilledButton(
          onPressed: busy ? null : send,
          child: const Text('Submit'),
        ),
      ],
    ),
  );
}

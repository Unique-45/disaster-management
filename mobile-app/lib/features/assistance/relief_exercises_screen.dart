import 'dart:convert';

import 'package:file_selector/file_selector.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';

class ReliefExercisesScreen extends StatefulWidget {
  const ReliefExercisesScreen({super.key});

  @override
  State<ReliefExercisesScreen> createState() => _ReliefExercisesScreenState();
}

class _ReliefExercisesScreenState extends State<ReliefExercisesScreen> {
  static const endpoint = '/api/v1/relief-exercises';
  static const categories = [
    'FOOD',
    'DRINKING_WATER',
    'SHELTER',
    'ESSENTIAL_SUPPLIES',
  ];
  static final pattern = RegExp(r'^exercise-[a-z0-9-]{1,60}$');
  final form = GlobalKey<FormState>();
  final reference = TextEditingController();
  final area = TextEditingController();
  final unit = TextEditingController();
  final quantity = TextEditingController();
  String kind = 'RELIEF';
  String category = categories.first;
  String? cursor;
  String? message;
  List<Map> cases = [];
  Map? detail;
  List<Map> documents = [];
  Map<String, dynamic>? draft;
  bool busy = false;

  ApiClient get api => context.read<ApiClient>();

  @override
  void dispose() {
    reference.dispose();
    area.dispose();
    unit.dispose();
    quantity.dispose();
    super.dispose();
  }

  Future<void> run(Future<void> Function() task) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await task();
    } on FormatException {
      if (mounted) {
        message = 'The document or service response could not be read.';
      }
    } on AppException catch (failure) {
      if (mounted) message = failure.message;
    } catch (_) {
      if (mounted) message = 'Exercise service unavailable.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  String title(String value) => value.replaceAll('_', ' ').toLowerCase();
  String? validate(String? value) => pattern.hasMatch(value?.trim() ?? '')
      ? null
      : 'Use an exercise-prefixed reference.';

  Future<void> load({String? next}) async {
    final response = await api.get(
      endpoint,
      queryParams: next == null ? null : {'cursor': next},
    );
    final data = response['data'] as Map;
    if (!mounted) return;
    final result = (data['items'] as List).whereType<Map>().toList();
    cases = next == null ? result : [...cases, ...result];
    cursor = data['nextCursor'] as String?;
    if (next == null) detail = null;
  }

  Future<void> submit() async {
    if (form.currentState?.validate() != true) return;
    final payload = draft ??= {
      'synthetic': true,
      'id': const Uuid().v4(),
      'kind': kind,
      'reference': reference.text.trim(),
      'area': area.text.trim(),
      if (kind == 'RELIEF') ...{
        'category': category,
        'unit': unit.text.trim(),
        'quantity': int.parse(quantity.text),
      },
    };
    final response = await api.post(endpoint, body: payload);
    if (!mounted) return;
    final record = (response['data'] as Map?)?['record'];
    if (response['success'] != true ||
        record is! Map ||
        record['id'] != payload['id']) {
      throw const FormatException('Invalid case receipt.');
    }
    draft = null;
    reference.clear();
    area.clear();
    unit.clear();
    quantity.clear();
    await load();
    if (mounted) message = 'Exercise case recorded.';
  }

  Future<void> open(String id) async {
    final response = await api.get('$endpoint/$id');
    if (!mounted) return;
    detail = response['data'] as Map;
    documents = [];
    final result = await api.get('$endpoint/$id/custody/documents');
    if (mounted) {
      documents = ((result['data'] as Map)['items'] as List).whereType<Map>().toList();
    }
  }

  Future<void> uploadEvidence(Map record) async {
    await run(() async {
      const textType = XTypeGroup(
        label: 'Exercise text',
        extensions: ['txt'],
        mimeTypes: ['text/plain'],
        uniformTypeIdentifiers: ['public.plain-text'],
      );
      final file = await openFile(acceptedTypeGroups: [textType]);
      if (file == null || !mounted) return;
      if (await file.length() > 8192) {
        message = 'Choose an exercise text file up to 8 KiB.';
        return;
      }
      final text = utf8.decode(await file.readAsBytes());
      if (!mounted) return;
      final id = record['id'] as String;
      final result = await api.post(
        '$endpoint/$id/custody/documents',
        body: {
          'category': 'APPLICATION',
          'content': text,
          'mediaType': 'text/plain',
          'previousVersion': documents.isEmpty ? 0 : documents.first['version'],
        },
      );
      final receipt = result['data'];
      if (result['success'] != true ||
          receipt is! Map ||
          receipt['id'] is! String) {
        throw const FormatException('Invalid document receipt');
      }
      await open(id);
      if (mounted) {
        message = 'Document version ${receipt['version']} received by backend.';
      }
    });
  }

  Future<void> act(String next) async {
    final record = detail!;
    var evidence = '';
    final value = await showDialog<String>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(title(next)),
        content: TextField(
          onChanged: (value) => evidence = value,
          decoration: const InputDecoration(
            labelText: 'Exercise evidence reference',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, evidence.trim()),
            child: const Text('Record'),
          ),
        ],
      ),
    );
    if (!mounted || value == null) return;
    await run(() async {
      final id = record['id'] as String;
      await api.patch(
        '$endpoint/$id',
        body: {
          'action': next,
          'revision': record['revision'],
          'reference': value,
        },
      );
      if (!mounted) return;
      await load();
      if (mounted) await open(id);
    });
  }

  @override
  Widget build(BuildContext context) {
    final editable = draft == null && !busy;
    final next = switch (detail?['status']) {
      'EVIDENCE_REQUESTED' => 'RESUBMIT',
      'HANDOVER_RECORDED' => 'CONFIRM_RECEIPT',
      'REJECTED' when detail?['kind'] == 'COMPENSATION' => 'APPEAL',
      _ => null,
    };
    return Scaffold(
      appBar: AppBar(title: const Text('Relief & recovery exercise')),
      body: Form(
        key: form,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            const Text(
              'Use synthetic references only. Exercise decisions do not establish financial eligibility or payment.',
            ),
            DropdownButtonFormField<String>(
              initialValue: kind,
              decoration: const InputDecoration(labelText: 'Application type'),
              items: ['RELIEF', 'COMPENSATION']
                  .map(
                    (value) => DropdownMenuItem(
                      value: value,
                      child: Text(title(value)),
                    ),
                  )
                  .toList(),
              onChanged: editable
                  ? (value) => setState(() => kind = value!)
                  : null,
            ),
            TextFormField(
              controller: reference,
              enabled: editable,
              validator: validate,
              decoration: const InputDecoration(
                labelText: 'Exercise reference',
              ),
            ),
            TextFormField(
              controller: area,
              enabled: editable,
              validator: validate,
              decoration: const InputDecoration(labelText: 'Exercise area'),
            ),
            if (kind == 'RELIEF') ...[
              DropdownButtonFormField<String>(
                initialValue: category,
                decoration: const InputDecoration(
                  labelText: 'Resource category',
                ),
                items: categories
                    .map(
                      (value) => DropdownMenuItem(
                        value: value,
                        child: Text(title(value)),
                      ),
                    )
                    .toList(),
                onChanged: editable
                    ? (value) => setState(() => category = value!)
                    : null,
              ),
              TextFormField(
                controller: unit,
                enabled: editable,
                validator: validate,
                decoration: const InputDecoration(labelText: 'Exercise unit'),
              ),
              TextFormField(
                controller: quantity,
                enabled: editable,
                keyboardType: TextInputType.number,
                validator: (value) {
                  final amount = int.tryParse(value ?? '');
                  return amount != null && amount > 0 && amount <= 10000
                      ? null
                      : 'Enter a quantity from 1 to 10,000.';
                },
                decoration: const InputDecoration(labelText: 'Quantity'),
              ),
            ],
            FilledButton(
              onPressed: busy ? null : () => run(submit),
              child: Text(
                draft == null
                    ? 'Submit exercise application'
                    : 'Retry application',
              ),
            ),
            if (draft != null)
              TextButton(
                onPressed: busy ? null : () => setState(() => draft = null),
                child: const Text('Edit application'),
              ),
            OutlinedButton(
              onPressed: busy ? null : () => run(load),
              child: const Text('Refresh my applications'),
            ),
            if (busy) const LinearProgressIndicator(),
            if (message case final text?)
              Semantics(liveRegion: true, child: Text(text)),
            for (final item in cases)
              ListTile(
                title: Text(item['reference'] as String),
                subtitle: Text(title(item['status'] as String)),
                onTap: busy
                    ? null
                    : () => run(() => open(item['id'] as String)),
              ),
            if (cursor case final page?)
              TextButton(
                onPressed: busy ? null : () => run(() => load(next: page)),
                child: const Text('Load older cases'),
              ),
            if (detail case final item?) ...[
              Text('${item['reference']} · ${title(item['status'] as String)}'),
              for (final row in (item['events'] as List).whereType<Map>())
                Text(
                  [
                    title(row['action'] as String),
                    if (row['citizenReason'] is String) row['citizenReason'],
                  ].join(' · '),
                ),
              if ([
                'SUBMITTED',
                'REJECTED',
                'EVIDENCE_REQUESTED',
              ].contains(item['status']))
                OutlinedButton(
                  onPressed: busy ? null : () => uploadEvidence(item),
                  child: const Text('Upload exercise document'),
                ),
              for (final doc in documents)
                ListTile(
                  title: Text(
                    'Supporting document · version ${doc['version']}',
                  ),
                  onTap: busy
                      ? null
                      : () => run(() async {
                          final result = await api.get(
                            '$endpoint/${item['id']}/custody/documents/${doc['id']}',
                          );
                          if (!context.mounted) return;
                          await showDialog<void>(
                            context: context,
                            builder: (dialog) => AlertDialog(
                              title: const Text('Your exercise document'),
                              content: SelectableText(
                                result['data']['content'] as String,
                              ),
                              actions: [
                                TextButton(
                                  onPressed: () => Navigator.pop(dialog),
                                  child: const Text('Close'),
                                ),
                              ],
                            ),
                          );
                        }),
                ),
              if (next != null)
                FilledButton(
                  onPressed: busy ? null : () => act(next),
                  child: Text(title(next)),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

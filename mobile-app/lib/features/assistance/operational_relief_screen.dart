import 'dart:convert';

import '../../core/widgets/citizen_scaffold.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';

String _label(Object? value) =>
    (value ?? '').toString().toLowerCase().replaceAll('_', ' ');

class OperationalReliefScreen extends StatefulWidget {
  const OperationalReliefScreen({super.key, this.recordId});
  final String? recordId;

  @override
  State<OperationalReliefScreen> createState() =>
      _OperationalReliefScreenState();
}

class _OperationalReliefScreenState extends State<OperationalReliefScreen> {
  static const path = '/api/v1/relief';
  late String? selected = widget.recordId;
  List<Map<String, dynamic>> records = [];
  Map<String, dynamic>? record;
  List<String> jurisdictions = [];
  Map<String, dynamic> units = {};
  String? jurisdiction;
  String? category;
  String? cursor;
  bool declaration = false;
  bool busy = false;
  String? message;
  String? failure;
  String? pendingSignature;
  String? pendingId;
  final quantity = TextEditingController();

  ApiClient get api => context.read<ApiClient>();

  @override
  void initState() {
    super.initState();
    run(load);
  }

  @override
  void dispose() {
    quantity.dispose();
    super.dispose();
  }

  Future<void> run(Future<void> Function() work) async {
    setState(() {
      busy = true;
      failure = null;
      message = null;
    });
    try {
      await work();
    } catch (error) {
      if (!mounted) return;
      failure = error is AppException
          ? error.message
          : 'The request could not be completed. Refresh or retry.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> load({bool more = false}) async {
    final key = selected;
    if (key != null) {
      final reply = await api.get('$path/$key');
      if (mounted) record = reply['data'] as Map<String, dynamic>;
      return;
    }
    if (!more) {
      final reply = await api.get('$path/policy');
      if (!mounted) return;
      final policy = reply['data'] as Map;
      jurisdictions = (policy['jurisdictions'] as List).cast<String>();
      units = policy['units'] as Map<String, dynamic>;
      if (!jurisdictions.contains(jurisdiction)) jurisdiction = null;
    }
    final reply = await api.get(
      path,
      queryParams: {if (more && cursor != null) 'cursor': cursor!},
    );
    if (!mounted) return;
    final data = reply['data'] as Map;
    final items = (data['items'] as List).cast<Map<String, dynamic>>();
    records = more ? [...records, ...items] : items;
    cursor = data['nextCursor'] as String?;
  }

  Future<Map<String, dynamic>> submit(
    String target,
    Map<String, dynamic> fields,
  ) async {
    final signature = jsonEncode([target, fields]);
    if (pendingSignature != signature) {
      pendingSignature = signature;
      pendingId = const Uuid().v4();
    }
    final reply = await api.post(
      target,
      body: {...fields, 'requestId': pendingId},
    );
    final data = reply['data'] as Map<String, dynamic>;
    pendingSignature = null;
    pendingId = null;
    return data;
  }

  Future<void> requestNeed() async {
    final count = int.tryParse(quantity.text);
    if (count == null ||
        count < 1 ||
        count > 10000 ||
        !declaration ||
        category == null ||
        jurisdiction == null) {
      throw const FormatException(
        'Provide quantity, category, jurisdiction and declaration.',
      );
    }
    final created = await submit(path, {
      'kind': 'RELIEF',
      'jurisdiction': jurisdiction,
      'category': category,
      'quantity': count,
      'declaration': true,
    });
    if (!mounted) return;
    selected = created['id'] as String;
    quantity.clear();
    declaration = false;
    await load();
    message = 'The need was recorded.';
  }

  Future<void> apply(String action) async {
    final current = record!;
    final updated = await submit('$path/${current['id']}/actions', {
      'revision': current['revision'],
      'action': action,
      'evidence': 'beneficiary-${action.toLowerCase()}',
    });
    if (!mounted) return;
    record = {...current, ...updated};
    await load();
    message = 'Status updated.';
  }

  @override
  Widget build(BuildContext context) {
    final current = record;
    final count = int.tryParse(quantity.text) ?? 0;
    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: const Text('Relief and recovery'),
        actions: [
          IconButton(
            tooltip: 'Refresh records',
            onPressed: busy ? null : () => run(load),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: ListView(
        padding: CitizenScaffold.pageInsets,
        children: [
          if (busy) const LinearProgressIndicator(),
          if (failure != null) ...[
            Text(failure!),
            OutlinedButton(
              onPressed: busy ? null : () => run(load),
              child: const Text('Refresh'),
            ),
          ],
          if (message != null) Text(message!),
          if (selected != null)
            TextButton(
              onPressed: busy
                  ? null
                  : () {
                      selected = null;
                      record = null;
                      run(load);
                    },
              child: const Text('All your relief and recovery records'),
            ),
          if (selected == null && (!busy || jurisdictions.isNotEmpty)) ...[
            if (jurisdictions.isNotEmpty) ...[
              Text(
                'Record a relief need',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              DropdownButtonFormField<String>(
                initialValue: jurisdiction,
                decoration: const InputDecoration(
                  labelText: 'Service jurisdiction',
                ),
                items: [
                  for (final key in jurisdictions)
                    DropdownMenuItem(value: key, child: Text(key)),
                ],
                onChanged: busy
                    ? null
                    : (value) => setState(() => jurisdiction = value),
              ),
              DropdownButtonFormField<String>(
                initialValue: category,
                decoration: const InputDecoration(labelText: 'Need category'),
                items: [
                  for (final entry in units.entries)
                    DropdownMenuItem(
                      value: entry.key,
                      child: Text(
                        '${_label(entry.key)} · ${_label(entry.value)}',
                      ),
                    ),
                ],
                onChanged: busy
                    ? null
                    : (value) => setState(() => category = value),
              ),
              TextField(
                controller: quantity,
                enabled: !busy,
                keyboardType: TextInputType.number,
                onChanged: (_) => setState(() {}),
                decoration: const InputDecoration(
                  labelText: 'Quantity (1 to 10,000)',
                ),
              ),
              CheckboxListTile(
                title: const Text(
                  'I confirm these details describe my relief need.',
                ),
                value: declaration,
                onChanged: busy
                    ? null
                    : (value) => setState(() => declaration = value == true),
              ),
              FilledButton(
                onPressed:
                    busy ||
                        count < 1 ||
                        count > 10000 ||
                        jurisdiction == null ||
                        category == null ||
                        !declaration
                    ? null
                    : () => run(requestNeed),
                child: const Text('Submit need'),
              ),
            ],
            if (!busy && failure == null && records.isEmpty)
              const Text('You have no recorded relief or recovery activity.'),
            for (final item in records)
              ListTile(
                title: Text(
                  (item['title'] as String?) ??
                      _label(item['category'] ?? item['kind']),
                ),
                subtitle: Text(_label(item['status'])),
                onTap: busy
                    ? null
                    : () {
                        selected = item['id'] as String;
                        record = null;
                        run(load);
                      },
              ),
            if (cursor != null)
              TextButton(
                onPressed: busy ? null : () => run(() => load(more: true)),
                child: const Text('Load older records'),
              ),
          ],
          if (current != null) ...[
            Text(
              (current['title'] as String?) ??
                  _label(current['category'] ?? current['kind']),
              style: Theme.of(context).textTheme.titleLarge,
            ),
            Text(_label(current['status'])),
            if (current['quantity'] != null)
              Text('${current['quantity']} ${_label(current['unit'])}'),
            if (current['dueAt'] != null) Text('Target: ${current['dueAt']}'),
            if (current['status'] == 'HANDOVER_RECORDED')
              const Text(
                'Confirm receipt only if you received the allocated relief. If the handover is incorrect, report a dispute.',
              ),
            for (final action
                in (current['actions'] as List? ?? []).cast<String>())
              OutlinedButton(
                onPressed: busy ? null : () => run(() => apply(action)),
                child: Text(_label(action)),
              ),
            for (final event
                in (current['events'] as List? ?? []).whereType<Map>())
              ListTile(
                title: Text(_label(event['action'])),
                subtitle: Text(
                  '${_label(event['status'])} · ${event['createdAt']}',
                ),
              ),
          ],
        ],
      ),
    );
  }
}

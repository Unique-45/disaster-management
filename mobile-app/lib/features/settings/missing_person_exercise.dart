import 'dart:async';

import '../../core/widgets/citizen_scaffold.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
import '../../core/utils/date_time_utils.dart';
import '../../data/remote/api_client.dart';

class MissingPersonExercise extends StatefulWidget {
  const MissingPersonExercise({super.key});

  @override
  State<MissingPersonExercise> createState() => _MissingPersonExerciseState();
}

class _MissingPersonExerciseState extends State<MissingPersonExercise> {
  static const endpoint = '/api/v1/missing-person-exercises';
  static final reference = RegExp(r'^exercise-[a-z0-9-]{1,60}$');
  final alias = TextEditingController();
  final area = TextEditingController();
  final form = GlobalKey<FormState>();
  List<dynamic> records = [];
  Map<String, dynamic>? pending;
  bool busy = false;
  String? message;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(run(load));
    });
  }

  @override
  void dispose() {
    alias.dispose();
    area.dispose();
    super.dispose();
  }

  Future<void> run(Future<void> Function(ApiClient) action) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await action(context.read<ApiClient>());
    } on AppException catch (error) {
      if (mounted) message = error.message;
    } catch (_) {
      if (mounted) message = 'Exercise case information is unavailable.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> load(ApiClient api) async {
    final result = await api.get(endpoint);
    final items = (result['data'] as Map?)?['items'];
    if (!mounted) return;
    if (result['success'] != true || items is! List) {
      throw const FormatException('Invalid case response');
    }
    records = items;
    if (records.isEmpty) message = 'No exercise cases recorded.';
  }

  Future<void> submit(ApiClient api) async {
    if (form.currentState?.validate() != true) return;
    final payload = pending ??= {
      'synthetic': true,
      'id': const Uuid().v4(),
      'alias': alias.text.trim(),
      'area': area.text.trim(),
    };
    final result = await api.post(endpoint, body: payload);
    if (!mounted) return;
    final record = (result['data'] as Map?)?['record'];
    if (result['success'] != true ||
        record is! Map ||
        record['id'] != payload['id']) {
      throw const FormatException('Invalid case receipt');
    }
    pending = null;
    alias.clear();
    area.clear();
    await load(api);
    if (mounted) message = 'Exercise case recorded.';
  }

  Future<void> openCase(ApiClient api, String id) async {
    final result = await api.get('$endpoint/${Uri.encodeComponent(id)}');
    if (!mounted) return;
    final record = result['data'];
    if (result['success'] != true ||
        record is! Map<String, dynamic> ||
        record['id'] != id ||
        record['alias'] is! String ||
        record['events'] is! List) {
      throw const FormatException('Invalid case history');
    }
    final events = List<Map<String, dynamic>>.from(record['events'] as List);
    unawaited(
      showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(record['alias'] as String),
          content: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('Current status: ${label(record['status'])}'),
                const SizedBox(height: 12),
                Text(
                  'Recent case activity',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                if (events.isEmpty) const Text('No case activity available.'),
                for (final event in events)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(label(event['action'])),
                    subtitle: switch (DateTime.tryParse(
                      event['createdAt']?.toString() ?? '',
                    )) {
                      final time? => Text(DateTimeUtils.formatForDisplay(time)),
                      null => null,
                    },
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Close'),
            ),
          ],
        ),
      ),
    );
  }

  String label(Object? value) => switch (value) {
    'SUBMITTED' || 'SUBMIT' => 'Submitted',
    'SEARCHING' => 'Search in progress',
    'ASSIGN' => 'Search team assigned',
    'SIGHTING_PENDING' => 'Sighting under review',
    'SIGHTING' => 'Sighting reported',
    'MATCH_CONFIRMED' || 'CONFIRM_MATCH' => 'Match confirmed',
    'REJECT_SIGHTING' => 'Sighting ruled out',
    'CLOSED' || 'CLOSE' => 'Closed',
    'REOPEN' => 'Reopened',
    _ => 'Status unavailable',
  };

  String? validate(String? value) => reference.hasMatch(value?.trim() ?? '')
      ? null
      : 'Use an exercise-prefixed identifier.';

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(title: const Text('Missing-person exercise')),
    body: Form(
      key: form,
      child: ListView(
        padding: CitizenScaffold.pageInsets,
        children: [
          const Text(
            'Enter synthetic identifiers only. Do not enter a real name, location or photograph.',
          ),
          TextFormField(
            controller: alias,
            enabled: pending == null && !busy,
            decoration: const InputDecoration(labelText: 'Exercise alias'),
            validator: validate,
          ),
          TextFormField(
            controller: area,
            enabled: pending == null && !busy,
            decoration: const InputDecoration(labelText: 'Exercise area'),
            validator: validate,
          ),
          FilledButton(
            onPressed: busy ? null : () => run(submit),
            child: Text(
              pending == null
                  ? 'Submit exercise case'
                  : 'Retry same exercise case',
            ),
          ),
          if (pending != null)
            TextButton(
              onPressed: busy ? null : () => setState(() => pending = null),
              child: const Text('Edit exercise identifiers'),
            ),
          OutlinedButton(
            onPressed: busy ? null : () => run(load),
            child: const Text('Refresh my cases'),
          ),
          if (busy) const LinearProgressIndicator(),
          if (message case final status?)
            Semantics(liveRegion: true, child: Text(status)),
          for (final item in records.whereType<Map>())
            if (item['id'] case final String id)
              ListTile(
                title: Text(item['alias']?.toString() ?? 'Exercise case'),
                subtitle: Text(label(item['status'])),
                trailing: const Icon(Icons.chevron_right),
                onTap: busy ? null : () => run((api) => openCase(api, id)),
              ),
        ],
      ),
    ),
  );
}

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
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

  String? validate(String? value) => reference.hasMatch(value?.trim() ?? '')
      ? null
      : 'Use an exercise-prefixed identifier.';

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Missing-person exercise')),
    body: Form(
      key: form,
      child: ListView(
        padding: const EdgeInsets.all(20),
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
            ListTile(
              title: Text(item['alias']?.toString() ?? 'Exercise case'),
              subtitle: Text(
                item['status']?.toString().replaceAll('_', ' ') ?? '',
              ),
            ),
        ],
      ),
    ),
  );
}

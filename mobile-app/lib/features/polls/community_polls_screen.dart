import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';

class CommunityPollsScreen extends StatefulWidget {
  const CommunityPollsScreen({super.key, this.pollId});
  final String? pollId;

  @override
  State<CommunityPollsScreen> createState() => _CommunityPollsScreenState();
}

class _CommunityPollsScreenState extends State<CommunityPollsScreen> {
  static const path = '/api/v1/polls';
  late String? selectedId = widget.pollId;
  List<Map<String, dynamic>> items = [];
  Map<String, dynamic>? poll;
  int? option;
  bool consent = false;
  bool busy = true;
  String? error;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    final id = selectedId;
    setState(() {
      busy = true;
      error = null;
      poll = null;
    });
    try {
      final reply = await context.read<ApiClient>().get(
        id == null ? path : '$path/$id',
      );
      final data = reply['data'] as Map<String, dynamic>;
      if (!mounted) return;
      setState(() {
        if (id == null) {
          items = (data['items'] as List).cast<Map<String, dynamic>>();
        } else {
          poll = data;
        }
        busy = false;
      });
    } catch (failure) {
      if (!mounted) return;
      setState(() {
        error = failure is AppException
            ? failure.message
            : 'Community polls could not be loaded.';
        busy = false;
      });
    }
  }

  Future<void> vote() async {
    final id = selectedId;
    if (id == null || option == null || !consent || busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final reply = await context.read<ApiClient>().post(
        '$path/$id/vote',
        body: {'option': option, 'consent': consent},
      );
      if ((reply['data'] as Map)['voted'] != true) {
        throw const FormatException('Missing vote receipt');
      }
      if (!mounted) return;
      await load();
    } catch (failure) {
      if (!mounted) return;
      setState(() {
        error = failure is AppException
            ? failure.message
            : 'Vote receipt unavailable. Retry or refresh to check.';
        busy = false;
      });
    }
  }

  void showPoll(String? id) {
    selectedId = id;
    option = null;
    consent = false;
    load();
  }

  @override
  Widget build(BuildContext context) {
    final current = poll;
    final voted = current?['voted'] == true;
    final results = current?['results'] as List?;
    final options = current?['options'] as List? ?? [];
    final canVote = current?['status'] == 'OPEN' && !voted;
    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: const Text('Community polls'),
        actions: [
          IconButton(
            tooltip: 'Refresh polls',
            onPressed: busy ? null : load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: ListView(
        padding: CitizenScaffold.pageInsets,
        children: [
          if (selectedId != null)
            TextButton(
              onPressed: busy ? null : () => showPoll(null),
              child: const Text('All eligible polls'),
            ),
          if (busy) const LinearProgressIndicator(),
          if (error != null) ...[
            Text(error!, semanticsLabel: error),
            OutlinedButton(
              onPressed: busy ? null : load,
              child: const Text('Refresh'),
            ),
          ],
          if (selectedId == null && !busy && error == null) ...[
            if (items.isEmpty)
              const Text('No polls are available for your audience.'),
            for (final item in items)
              ListTile(
                title: Text(item['title'] as String),
                subtitle: Text((item['status'] as String).toLowerCase()),
                onTap: () => showPoll(item['id'] as String),
              ),
          ],
          if (current != null) ...[
            Text(
              current['title'] as String,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            Text(current['purpose'] as String),
            Text('Audience jurisdiction: ${current['jurisdictionKey']}'),
            Text('Status: ${(current['status'] as String).toLowerCase()}'),
            if (current['closesAt'] != null)
              Text('Scheduled close: ${current['closesAt']} UTC'),
            if (voted) const Text('Your response was recorded.'),
            if (canVote) ...[
              for (var index = 0; index < options.length; index++)
                ChoiceChip(
                  label: Text(options[index] as String),
                  selected: option == index,
                  onSelected: busy
                      ? null
                      : (_) => setState(() => option = index),
                ),
              CheckboxListTile(
                value: consent,
                onChanged: busy
                    ? null
                    : (value) => setState(() => consent = value == true),
                title: const Text(
                  'I agree to record one response for the purpose shown.',
                ),
                subtitle: const Text(
                  'The service uses a protected account token to prevent duplicate responses. Published counts are grouped and individual responses are retained for 30 days after voting ends.',
                ),
                controlAffinity: ListTileControlAffinity.leading,
              ),
              FilledButton(
                onPressed: option != null && consent && !busy ? vote : null,
                child: const Text('Submit response'),
              ),
            ],
            if (results != null) ...[
              Text('Results', style: Theme.of(context).textTheme.titleMedium),
              for (var index = 0; index < options.length; index++)
                ListTile(
                  title: Text(options[index] as String),
                  subtitle: Text(
                    (results[index] as List?)?.join('–') ?? 'Count withheld',
                  ),
                ),
            ],
          ],
        ],
      ),
    );
  }
}

import '../../data/local/protected_report_store.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../data/remote/remote_emergency_repository.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';

const _categories = {
  'FOOD': 'Food',
  'DRINKING_WATER': 'Drinking water',
  'SHELTER': 'Temporary shelter',
  'ESSENTIAL_SUPPLIES': 'Clothing and essential supplies',
  'MEDICAL_SUPPLIES': 'Sealed medical supplies',
  'TRANSPORT': 'Non-emergency transportation',
  'OTHER': 'Other low-risk assistance',
  'RESCUE_LOGISTICS': 'Low-risk rescue logistics',
};

String _label(String value) => value.toLowerCase().replaceAll('_', ' ');
String _error(Object failure) => failure is AppException
    ? failure.message
    : 'The service is unavailable. Try again.';

Map<String, dynamic> _data(Map<String, dynamic> response) {
  final data = response['data'];
  if (response['success'] != true || data is! Map<String, dynamic>) {
    throw const NetworkException('The service returned an invalid response.');
  }
  return data;
}

class CommunityScreen extends StatefulWidget {
  const CommunityScreen({super.key});

  @override
  State<CommunityScreen> createState() => _CommunityScreenState();
}

class _CommunityScreenState extends State<CommunityScreen> {
  late Future<Map<String, dynamic>> records;
  bool busy = false;

  ApiClient get api => context.read<ApiClient>();
  Future<Map<String, dynamic>> load() async =>
      _data(await api.get('/api/v1/community/listings'));

  @override
  void initState() {
    super.initState();
    records = load();
  }

  void refresh() => setState(() => records = load());

  Future<void> action(String path, {Map<String, dynamic>? body}) async {
    if (busy) return;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => busy = true);
    try {
      _data(await api.post(path, body: body));
      if (mounted) refresh();
    } catch (error) {
      if (mounted) {
        messenger.showSnackBar(SnackBar(content: Text(_error(error))));
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> apply(
    String matchId,
    String code,
    String label, {
    bool evidence = false,
  }) async {
    final note = evidence
        ? await showDialog<String>(
            context: context,
            builder: (_) => _EvidenceDialog(label: label),
          )
        : null;
    if (!mounted || (evidence && note == null)) return;
    await action(
      '/api/v1/community/matches/$matchId/actions',
      body: {'action': code, 'reason': ?note},
    );
  }

  Widget record(Map<String, dynamic> entry) {
    final kind = entry['kind'] as String;
    final status = entry['status'] as String;
    final match =
        (entry['offerMatch'] ?? entry['requestMatch']) as Map<String, dynamic>?;
    final matchId = match?['id'] as String?;
    final (code, text, evidence) = switch ((kind, status)) {
      ('OFFER', 'MATCHED') => ('ACCEPT', 'Accept match', false),
      ('OFFER', 'ACCEPTED') => ('START', 'Start assistance', false),
      ('OFFER', 'IN_PROGRESS') => (
        'SUBMIT_COMPLETION',
        'Submit completion evidence',
        true,
      ),
      ('REQUEST', 'COMPLETION_SUBMITTED') => (
        'CONFIRM_FULFILLMENT',
        'Confirm received help',
        true,
      ),
      _ => (null, null, false),
    };
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '${kind == 'OFFER' ? 'Offer' : 'Request'} · ${_categories[entry['category']]}',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 6),
            Text(
              '${entry['area']}${entry['quantity'] == null ? '' : ' · Quantity ${entry['quantity']}'}',
            ),
            const SizedBox(height: 6),
            Text(entry['description'] as String),
            const SizedBox(height: 8),
            Chip(label: Text(_label(status))),
            if (entry['linkedEmergency'] == true)
              const Text('Linked to an emergency'),
            if (status == 'OPEN')
              TextButton(
                onPressed: busy
                    ? null
                    : () => action(
                        '/api/v1/community/listings/${entry['id']}/cancel',
                      ),
                child: const Text('Cancel listing'),
              ),
            if (matchId != null && code != null && text != null)
              FilledButton.tonal(
                onPressed: busy
                    ? null
                    : () => apply(matchId, code, text, evidence: evidence),
                child: Text(text),
              ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Community assistance'),
        actions: [
          IconButton(
            onPressed: busy ? null : refresh,
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
          ),
        ],
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                'Request or offer low-risk help',
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              const SizedBox(height: 8),
              const Text(
                'Use a general area, such as a neighborhood. Keep addresses, phone numbers and medical details private. Emergency response is coordinated separately.',
              ),
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: busy
                    ? null
                    : () async {
                        final result = await Navigator.push<bool>(
                          context,
                          MaterialPageRoute(
                            builder: (_) => CommunityListingScreen(api: api),
                          ),
                        );
                        if (mounted && result == true) refresh();
                      },
                icon: const Icon(Icons.add),
                label: const Text('New request or offer'),
              ),
              const SizedBox(height: 24),
              Text(
                'My requests and offers',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              FutureBuilder<Map<String, dynamic>>(
                future: records,
                builder: (context, snapshot) {
                  if (snapshot.connectionState != ConnectionState.done) {
                    return const Padding(
                      padding: EdgeInsets.all(24),
                      child: Center(child: CircularProgressIndicator()),
                    );
                  }
                  if (snapshot.hasError) {
                    return Padding(
                      padding: const EdgeInsets.all(12),
                      child: Text(_error(snapshot.error!)),
                    );
                  }
                  final items = (snapshot.data?['items'] as List?) ?? [];
                  if (items.isEmpty) {
                    return const Padding(
                      padding: EdgeInsets.all(12),
                      child: Text('You have no assistance listings.'),
                    );
                  }
                  return Column(
                    children: items
                        .cast<Map<String, dynamic>>()
                        .map(record)
                        .toList(),
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _EvidenceDialog extends StatefulWidget {
  const _EvidenceDialog({required this.label});
  final String label;
  @override
  State<_EvidenceDialog> createState() => _EvidenceDialogState();
}

class _EvidenceDialogState extends State<_EvidenceDialog> {
  final form = GlobalKey<FormState>();
  String note = '';
  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.label),
    content: Form(
      key: form,
      child: TextFormField(
        autofocus: true,
        maxLength: 500,
        maxLines: 3,
        decoration: const InputDecoration(
          labelText: 'What was delivered or received?',
        ),
        onChanged: (value) => note = value.trim(),
        validator: (_) => note.length < 4 ? 'Enter a brief description.' : null,
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: () {
          if (form.currentState!.validate()) Navigator.pop(context, note);
        },
        child: const Text('Record'),
      ),
    ],
  );
}

class CommunityListingScreen extends StatefulWidget {
  const CommunityListingScreen({
    super.key,
    required this.api,
    this.incidentId,
    this.nearbyNotificationId,
  });
  final ApiClient api;
  final String? incidentId;
  final String? nearbyNotificationId;
  bool get linked => incidentId != null || nearbyNotificationId != null;
  @override
  State<CommunityListingScreen> createState() => _NewListingScreenState();
}

class _NewListingScreenState extends State<CommunityListingScreen> {
  final form = GlobalKey<FormState>();
  late String kind = widget.nearbyNotificationId != null ? 'OFFER' : 'REQUEST';
  Map<String, dynamic>? pending;
  bool get locked => busy || pending != null;
  String category = 'FOOD';
  String description = '';
  String area = '';
  int? quantity;
  bool busy = false;
  String? error;

  Future<void> save() async {
    if (busy || !form.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    final body =
        pending ??
        {
          'clientSubmissionId': const Uuid().v4(),
          'kind': kind,
          'category': category,
          'description': description,
          'area': area,
          if (quantity != null) 'quantity': quantity,
          if (widget.incidentId != null) 'incidentId': widget.incidentId,
          if (widget.nearbyNotificationId != null)
            'nearbyNotificationId': widget.nearbyNotificationId,
        };
    setState(() {
      pending = body;
      busy = true;
      error = null;
    });
    try {
      if (context.read<ProtectedReportStore?>() != null) {
        final repo =
            context.read<EmergencyRepository>() as RemoteEmergencyRepository;
        final received = await repo.submitQueuedAction('ASSISTANCE', body);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              received
                  ? 'Listing received.'
                  : 'Listing saved on this device. Check pending submissions.',
            ),
          ),
        );
        Navigator.pop(context, received);
        return;
      }
      _data(await widget.api.post('/api/v1/community/listings', body: body));
      if (mounted) Navigator.pop(context, true);
    } catch (failure) {
      if (!mounted) return;
      setState(() {
        if (failure is ValidationException ||
            failure is ServerException &&
                failure.statusCode >= 400 &&
                failure.statusCode < 500) {
          pending = null;
        }
        error = pending == null
            ? _error(failure)
            : 'Receipt unconfirmed. Retry this listing with the same ID.';
      });
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('New assistance listing')),
    body: Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 640),
        child: Form(
          key: form,
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              if (widget.linked)
                const Text(
                  'This listing will be submitted for the associated emergency.',
                ),
              DropdownButtonFormField<String>(
                initialValue: kind,
                decoration: const InputDecoration(labelText: 'Listing type'),
                items: const [
                  DropdownMenuItem(
                    value: 'REQUEST',
                    child: Text('Request help'),
                  ),
                  DropdownMenuItem(value: 'OFFER', child: Text('Offer help')),
                ],
                onChanged: locked || widget.linked
                    ? null
                    : (value) => setState(() => kind = value!),
              ),
              const SizedBox(height: 16),
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: category,
                decoration: const InputDecoration(labelText: 'Category'),
                items: _categories.entries
                    .map(
                      (entry) => DropdownMenuItem(
                        value: entry.key,
                        child: Text(entry.value),
                      ),
                    )
                    .toList(),
                onChanged: locked
                    ? null
                    : (value) => setState(() => category = value!),
              ),
              const SizedBox(height: 16),
              TextFormField(
                maxLength: 120,
                enabled: !locked,
                decoration: const InputDecoration(
                  labelText: 'Neighborhood or general area',
                ),
                onChanged: (value) => area = value.trim(),
                validator: (_) =>
                    area.length < 2 ? 'Enter a general area.' : null,
              ),
              const SizedBox(height: 8),
              TextFormField(
                maxLength: 500,
                maxLines: 4,
                enabled: !locked,
                decoration: InputDecoration(
                  labelText: kind == 'OFFER'
                      ? 'What can you provide, and when?'
                      : 'What do you need?',
                ),
                onChanged: (value) => description = value.trim(),
                validator: (_) => description.length < 5
                    ? 'Describe the assistance in at least 5 characters.'
                    : null,
              ),
              const SizedBox(height: 8),
              TextFormField(
                keyboardType: TextInputType.number,
                enabled: !locked,
                decoration: const InputDecoration(
                  labelText: 'Quantity (optional)',
                ),
                onChanged: (value) => quantity = int.tryParse(value.trim()),
                validator: (value) =>
                    value!.trim().isEmpty ||
                        (quantity != null && quantity! > 0 && quantity! <= 1000)
                    ? null
                    : 'Enter a whole number from 1 to 1000.',
              ),
              const SizedBox(height: 16),
              if (error != null)
                Text(
                  error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              FilledButton(
                onPressed: busy ? null : save,
                child: Text(
                  busy
                      ? 'Submitting…'
                      : pending != null
                      ? 'Retry same listing'
                      : 'Submit listing',
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class CommunityRewardsScreen extends StatefulWidget {
  const CommunityRewardsScreen({super.key});

  @override
  State<CommunityRewardsScreen> createState() => _CommunityRewardsScreenState();
}

class _CommunityRewardsScreenState extends State<CommunityRewardsScreen> {
  late Future<Map<String, dynamic>> wallet;
  late Future<Map<String, dynamic>> leaderboard;
  bool updatingVisibility = false;

  Future<Map<String, dynamic>> loadLeaderboard() async => _data(
    await context.read<ApiClient>().get('/api/v1/community/leaderboard'),
  );

  Future<void> updateVisibility(bool optIn) async {
    if (updatingVisibility) return;
    setState(() => updatingVisibility = true);
    try {
      _data(
        await context.read<ApiClient>().post(
          '/api/v1/community/leaderboard/visibility',
          body: {'optIn': optIn},
        ),
      );
      if (mounted) setState(() => leaderboard = loadLeaderboard());
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(_error(error))));
      }
    } finally {
      if (mounted) setState(() => updatingVisibility = false);
    }
  }

  Future<Map<String, dynamic>> load({String? cursor}) async => _data(
    await context.read<ApiClient>().get(
      '/api/v1/community/rewards',
      queryParams: cursor == null ? null : {'cursor': cursor},
    ),
  );

  bool loadingOlder = false;

  Future<void> older(Map<String, dynamic> current, String cursor) async {
    if (loadingOlder) return;
    final previous = wallet;
    setState(() => loadingOlder = true);
    try {
      final page = await load(cursor: cursor);
      if (mounted && identical(wallet, previous)) {
        setState(
          () => wallet = Future.value({
            ...page,
            'items': [
              ...(current['items'] as List),
              ...(page['items'] as List),
            ],
          }),
        );
      }
    } catch (failure) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(_error(failure))));
      }
    } finally {
      if (mounted) setState(() => loadingOlder = false);
    }
  }

  @override
  void initState() {
    super.initState();
    wallet = load();
    leaderboard = loadLeaderboard();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Contribution rewards'),
      actions: [
        IconButton(
          onPressed: () => setState(() {
            wallet = load();
            leaderboard = loadLeaderboard();
          }),
          icon: const Icon(Icons.refresh),
          tooltip: 'Refresh',
        ),
      ],
    ),
    body: FutureBuilder<Map<String, dynamic>>(
      future: wallet,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Text(_error(snapshot.error!)),
            ),
          );
        }
        final data = snapshot.data!;
        final verified = data['verifiedContributions'] as int;
        final badges = (data['badges'] as List).cast<String>();
        final entries = (data['items'] as List).cast<Map<String, dynamic>>();
        return Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 700),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Card(
                  color: Theme.of(context).colorScheme.primaryContainer,
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('AVAILABLE RECOGNITION POINTS'),
                        Text(
                          '${data['availablePoints']}',
                          style: Theme.of(context).textTheme.displayMedium,
                        ),
                        Text(
                          '$verified verified contributions · ${data['pendingContributions']} awaiting review',
                        ),
                        const SizedBox(height: 8),
                        Text(
                          '${data['lifetimeEarned']} lifetime points · ${data['reversed']} reversed',
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                Text(
                  'Achievements',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                if (badges.isNotEmpty)
                  Wrap(
                    spacing: 8,
                    children: badges
                        .map(
                          (name) => Chip(
                            avatar: const Icon(
                              Icons.workspace_premium_outlined,
                              size: 17,
                            ),
                            label: Text(name),
                          ),
                        )
                        .toList(),
                  ),
                if (verified < 5) ...[
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    child: LinearProgressIndicator(
                      value: verified / 5,
                      semanticsLabel: 'Community Ally progress',
                    ),
                  ),
                  Text(
                    '$verified of 5 verified contributions for Community Ally',
                  ),
                ],
                const SizedBox(height: 24),
                Text(
                  'Contribution history',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                if (entries.isEmpty)
                  const Padding(
                    padding: EdgeInsets.only(top: 12),
                    child: Text('Verified contributions will appear here.'),
                  ),
                ...entries.map((entry) {
                  final category = entry['match']?['offer']?['category'];
                  final ground = entry['groundReportId'] != null;
                  final points = entry['points'] as int;
                  return ListTile(
                    leading: Icon(
                      points > 0
                          ? Icons.volunteer_activism_outlined
                          : Icons.history,
                    ),
                    title: Text(
                      ground
                          ? 'Ground observation'
                          : _categories[category] ?? 'Community assistance',
                    ),
                    subtitle: Text(
                      [
                        '${points > 0 ? 'Verified contribution' : 'Credit reversed'} · ${DateTime.parse(entry['createdAt'] as String).toLocal().toString().split('.').first}',
                        if (entry['citizenReason'] is String)
                          entry['citizenReason'] as String,
                        if (ground)
                          'Ground report ${entry['groundReportId']}'
                        else
                          'Assistance match ${entry['matchId']}',
                        if (entry['originalId'] != null)
                          'Original credit ${entry['originalId']}',
                      ].join('\n'),
                    ),
                    trailing: Text('${points > 0 ? '+' : ''}$points pts'),
                  );
                }),
                if (data['nextCursor'] case final String cursor)
                  OutlinedButton(
                    onPressed: loadingOlder ? null : () => older(data, cursor),
                    child: Text(
                      loadingOlder ? 'Loading…' : 'Load older transactions',
                    ),
                  ),
                const SizedBox(height: 24),
                Text(
                  'Community leaderboard',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const Text(
                  'Share your verified points under a generated alias in this local demo.',
                ),
                FutureBuilder<Map<String, dynamic>>(
                  future: leaderboard,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState != ConnectionState.done) {
                      return const LinearProgressIndicator();
                    }
                    if (snapshot.hasError) {
                      return Padding(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        child: Text(_error(snapshot.error!)),
                      );
                    }
                    final data = snapshot.data!;
                    final myAlias = data['ownAlias'] as String?;
                    final ranked = (data['items'] as List)
                        .cast<Map<String, dynamic>>();
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        SwitchListTile(
                          contentPadding: EdgeInsets.zero,
                          title: const Text('Share my points'),
                          subtitle: myAlias == null ? null : Text(myAlias),
                          value: data['optedIn'] == true,
                          onChanged: updatingVisibility
                              ? null
                              : updateVisibility,
                        ),
                        if (ranked.isEmpty)
                          const Text('No opted-in volunteers have points yet.'),
                        ...ranked.map(
                          (row) => ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: CircleAvatar(
                              child: Text('${row['rank']}'),
                            ),
                            title: Text('${row['alias']}'),
                            trailing: Text('${row['points']} pts'),
                          ),
                        ),
                      ],
                    );
                  },
                ),
              ],
            ),
          ),
        );
      },
    ),
  );
}

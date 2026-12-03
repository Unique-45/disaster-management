import '../../data/local/protected_report_store.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../data/remote/remote_emergency_repository.dart';
import 'package:flutter/material.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../../core/widgets/citizen_page.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';

import '../profile/services/citizen_wallet.dart';
import '../profile/widgets/locked_achievements.dart';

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
  bool shareTaskEvidence = false;
  Future<Map<String, dynamic>>? nearby;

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
      body: {
        'action': code,
        'reason': ?note,
        if (shareTaskEvidence &&
            (code == 'START' || code == 'SUBMIT_COMPLETION'))
          'includeLocationEvidence': true,
      },
    );
  }

  Future<void> showDetails(
    String matchId,
    bool destination, {
    bool listing = false,
  }) async {
    try {
      final data = _data(
        await api.get(
          listing
              ? '/api/v1/community/listings/$matchId/history'
              : '/api/v1/community/matches/$matchId/${destination ? 'destination' : 'history'}',
        ),
      );
      if (!mounted) return;
      final detail = destination
          ? "${data['area']}\n${data['description']}\n${data['latitude']}, ${data['longitude']}"
          : (data['items'] as List)
                .map(
                  (entry) =>
                      "${_label(entry['status'] as String)} · ${entry['createdAt']}",
                )
                .join('\n');
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(
            destination ? 'Authorized meeting point' : 'Assistance history',
          ),
          content: SingleChildScrollView(child: SelectableText(detail)),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Close'),
            ),
          ],
        ),
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(_error(error))));
      }
    }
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
            if (matchId == null)
              TextButton(
                onPressed: () =>
                    showDetails(entry['id'] as String, false, listing: true),
                child: const Text('History'),
              ),
            if (matchId != null) ...[
              TextButton(
                onPressed: () => showDetails(matchId, false),
                child: const Text('History'),
              ),
              if (kind == 'OFFER' && ['MATCHED', 'ACCEPTED'].contains(status))
                TextButton(
                  onPressed: busy
                      ? null
                      : () => apply(matchId, 'WITHDRAW', 'Withdraw'),
                  child: const Text('Withdraw response'),
                ),
              if (kind == 'REQUEST' && ['MATCHED', 'ACCEPTED'].contains(status))
                TextButton(
                  onPressed: busy
                      ? null
                      : () =>
                            apply(matchId, 'CANCEL_REQUEST', 'Cancel request'),
                  child: const Text('Cancel matched request'),
                ),
              if (kind == 'OFFER' &&
                  ['ACCEPTED', 'IN_PROGRESS'].contains(status))
                TextButton(
                  onPressed: () => showDetails(matchId, true),
                  child: const Text('Meeting point'),
                ),
              if (kind == 'REQUEST' &&
                  [
                    'COMPLETION_SUBMITTED',
                    'FULFILLMENT_CONFIRMED',
                  ].contains(status))
                TextButton(
                  onPressed: busy
                      ? null
                      : () => apply(
                          matchId,
                          'DISPUTE',
                          'Dispute completion',
                          evidence: true,
                        ),
                  child: const Text('Dispute completion'),
                ),
            ],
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
    return CitizenScaffold(
      appBar: CitizenAppBar(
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
            padding: CitizenScaffold.pageInsets,
            children: [
              const Card(
                margin: EdgeInsets.zero,
                color: Color(0xFFDFF1EE),
                child: ListTile(
                  leading: Icon(
                    Icons.volunteer_activism_outlined,
                    color: Color(0xFF087475),
                  ),
                  title: Text('Request or offer low-risk help'),
                  subtitle: Text(
                    'Use a general area and keep personal details private. For immediate danger, use Emergency or SOS.',
                  ),
                ),
              ),
              const SizedBox(height: 14),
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
              const SizedBox(height: 20),
              Text(
                'Nearby requests',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 8),
              OutlinedButton.icon(
                onPressed: busy
                    ? null
                    : () => setState(() {
                        nearby = api
                            .get('/api/v1/community/nearby-requests')
                            .then(_data);
                      }),
                icon: const Icon(Icons.near_me_outlined),
                label: const Text('Find nearby requests'),
              ),
              if (nearby != null)
                FutureBuilder<Map<String, dynamic>>(
                  future: nearby,
                  builder: (context, snapshot) {
                    if (snapshot.hasError) return Text(_error(snapshot.error!));
                    final result = snapshot.data;
                    if (result == null) return const LinearProgressIndicator();
                    if (result['state'] == 'LOCATION_UNAVAILABLE') {
                      return const Text(
                        'A current shared nearby location is required.',
                      );
                    }
                    if (result['state'] != 'AVAILABLE') {
                      return const Text('Nearby discovery is unavailable.');
                    }
                    final items = result['items'] as List;
                    if (items.isEmpty) {
                      return const Text('No eligible requests nearby.');
                    }
                    return Column(
                      children: [
                        for (final item in items)
                          ListTile(
                            title: Text(
                              _categories[item['category']] ??
                                  'Community assistance',
                            ),
                            trailing: Wrap(
                              children: [
                                for (final response in ['accept', 'decline'])
                                  TextButton(
                                    onPressed: busy
                                        ? null
                                        : () async {
                                            await action(
                                              '/api/v1/community/nearby-requests/${item['id']}/$response',
                                            );
                                            if (mounted) {
                                              setState(
                                                () => nearby = api
                                                    .get(
                                                      '/api/v1/community/nearby-requests',
                                                    )
                                                    .then(_data),
                                              );
                                            }
                                          },
                                    child: Text(
                                      response == 'accept'
                                          ? 'Accept request'
                                          : 'Decline',
                                    ),
                                  ),
                              ],
                            ),
                          ),
                      ],
                    );
                  },
                ),
              const SizedBox(height: 14),
              Card(
                margin: EdgeInsets.zero,
                child: SwitchListTile(
                  secondary: const Icon(Icons.location_on_outlined),
                  value: shareTaskEvidence,
                  title: const Text(
                    'Include location evidence for shared meeting points',
                  ),
                  onChanged: busy
                      ? null
                      : (value) => setState(() => shareTaskEvidence = value),
                ),
              ),
              const SizedBox(height: 20),
              Text(
                'My requests and offers',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 8),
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
                    return const Card(
                      margin: EdgeInsets.zero,
                      child: ListTile(
                        leading: Icon(Icons.inbox_outlined),
                        title: Text('You have no assistance listings.'),
                      ),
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
  bool shareMeetingPoint = false;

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
          if (kind == 'REQUEST' && shareMeetingPoint) 'shareMeetingPoint': true,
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
      if (body['shareMeetingPoint'] != true &&
          context.read<ProtectedReportStore?>() != null) {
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
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(title: const Text('New assistance listing')),
    body: Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 640),
        child: Form(
          key: form,
          child: ListView(
            padding: CitizenScaffold.pageInsets,
            children: [
              if (kind == 'REQUEST')
                SwitchListTile(
                  title: const Text(
                    'Share my current nearby position with an accepted helper',
                  ),
                  value: shareMeetingPoint,
                  onChanged: busy || pending != null
                      ? null
                      : (value) => setState(() => shareMeetingPoint = value),
                ),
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
  CitizenWallet get _wallet => context.read<CitizenWallet>();

  bool loadingOlder = false;

  Future<void> older(Map<String, dynamic> current, String cursor) async {
    if (loadingOlder) return;
    final previous = wallet;
    setState(() => loadingOlder = true);
    try {
      final page = await _wallet.loadPage(cursor: cursor);
      if (mounted && identical(wallet, previous)) {
        setState(
          () => wallet = Future.value({
            ...current,
            'nextCursor': page['nextCursor'],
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
    wallet = _wallet.refresh();
  }

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(
      title: const Text('My Wallet'),
      actions: [
        IconButton(
          onPressed: () => setState(() {
            wallet = _wallet.refresh();
          }),
          icon: const Icon(Icons.refresh),
          tooltip: 'Refresh',
        ),
      ],
    ),
    body: FutureBuilder<Map<String, dynamic>>(
      future: wallet,
      builder: (context, snapshot) {
        if (!snapshot.hasData && !snapshot.hasError) {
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
        final entries = (data['items'] as List).cast<Map<String, dynamic>>();
        return Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 700),
            child: ListView(
              padding: CitizenScaffold.pageInsets,
              children: [
                if (snapshot.connectionState != ConnectionState.done)
                  const LinearProgressIndicator(),
                Card(
                  margin: EdgeInsets.zero,
                  color: const Color(0xFF173B6B),
                  child: Padding(
                    padding: const EdgeInsets.all(22),
                    child: DefaultTextStyle.merge(
                      style: const TextStyle(color: Colors.white),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Row(
                            children: [
                              Icon(
                                Icons.account_balance_wallet_outlined,
                                color: Colors.white,
                              ),
                              SizedBox(width: 10),
                              Expanded(
                                child: Text('Available recognition points'),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          Text(
                            MaterialLocalizations.of(
                              context,
                            ).formatDecimal(data['availablePoints'] as int),
                            style: Theme.of(context).textTheme.displayMedium
                                ?.copyWith(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w700,
                                ),
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 16,
                            runSpacing: 8,
                            children: [
                              Text('$verified verified contributions'),
                              Text(
                                "${data['pendingContributions']} awaiting review",
                              ),
                              Text("${data['lifetimeEarned']} lifetime points"),
                              Text("${data['reversed']} reversed"),
                              if (data['deducted'] is int)
                                Text("${data['deducted']} deducted"),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                const LockedAchievements(),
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
                  final transaction = switch (entry['kind']) {
                    'PENALTY_DEBIT' => 'False-report deduction',
                    'PENALTY_CORRECTION' => 'Penalty correction',
                    _ =>
                      points > 0 ? 'Verified contribution' : 'Credit reversed',
                  };
                  return Card(
                    child: ListTile(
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
                          '$transaction · ${DateTime.parse(entry['createdAt'] as String).toLocal().toString().split('.').first}',
                          "Transaction ${entry['id']} · Policy ${entry['policy']}",
                          if (entry['penaltyId'] != null)
                            "Case ${entry['penaltyId']}",
                          if (entry['citizenReason'] is String)
                            entry['citizenReason'] as String,
                          if (ground)
                            'Ground report ${entry['groundReportId']}'
                          else
                            'Assistance match ${entry['matchId']}',
                          if (entry['originalId'] != null)
                            'Original transaction ${entry['originalId']}',
                        ].join('\n'),
                      ),
                      trailing: Text('${points > 0 ? '+' : ''}$points pts'),
                    ),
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
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.emoji_events_outlined),
                  title: const Text('Community leaderboard'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () => Navigator.push<void>(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const CommunityLeaderboardScreen(),
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    ),
  );
}

class CommunityLeaderboardScreen extends StatefulWidget {
  const CommunityLeaderboardScreen({super.key});

  @override
  State<CommunityLeaderboardScreen> createState() =>
      _CommunityLeaderboardScreenState();
}

class _CommunityLeaderboardScreenState
    extends State<CommunityLeaderboardScreen> {
  late Future<Map<String, dynamic>> leaderboard;
  bool updatingVisibility = false;
  String rankingPeriod = 'overall';

  Future<Map<String, dynamic>> loadLeaderboard() async => _data(
    await context.read<ApiClient>().get(
      '/api/v1/community/leaderboard',
      queryParams: {'period': rankingPeriod},
    ),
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

  @override
  void initState() {
    super.initState();
    leaderboard = loadLeaderboard();
  }

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(
      title: const Text('Community leaderboard'),
      actions: [
        IconButton(
          tooltip: 'Refresh leaderboard',
          icon: const Icon(Icons.refresh),
          onPressed: () => setState(() => leaderboard = loadLeaderboard()),
        ),
      ],
    ),
    body: CitizenPage(
      children: [
        const Text('Share your verified points under a generated alias.'),
        DropdownButton<String>(
          value: rankingPeriod,
          items: const [
            DropdownMenuItem(value: 'overall', child: Text('Overall')),
            DropdownMenuItem(value: 'month', child: Text('This month (UTC)')),
          ],
          onChanged: (period) {
            if (period == null || period == rankingPeriod) return;
            setState(() {
              rankingPeriod = period;
              leaderboard = loadLeaderboard();
            });
          },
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
            final ranked = (data['items'] as List).cast<Map<String, dynamic>>();
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Share my points'),
                  subtitle: myAlias == null ? null : Text(myAlias),
                  value: data['optedIn'] == true,
                  onChanged: updatingVisibility ? null : updateVisibility,
                ),
                if (ranked.isEmpty)
                  const Text('No opted-in volunteers have points yet.'),
                ...ranked.map(
                  (row) => ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: CircleAvatar(child: Text('${row['rank']}')),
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
  );
}

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/errors/app_exception.dart';
import '../../../core/widgets/citizen_scaffold.dart';
import '../../../data/remote/api_client.dart';
import '../../../data/remote/remote_emergency_repository.dart';
import '../../../data/repositories/emergency_repository.dart';
import '../../../models/sync_state.dart';
import '../../settings/citizen_profile.dart';
import '../../settings/citizen_session.dart';
import '../profile_controller.dart';
import '../services/citizen_wallet.dart';
import '../widgets/profile_bottom_nav.dart';
import 'profile_destinations.dart';

const _ink = Color(0xFF101D51);
const _blue = Color(0xFF0868E7);
const _muted = Color(0xFF4F6490);
const _line = Color(0xFFD6E5F9);
const _red = Color(0xFFCB1829);

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late final ApiClient? _api;
  late final bool _simulation;
  String? _displayName;
  String? _maskedEmail;
  int? _reports;
  String _rank = '—';
  bool _loading = false;
  bool _loadFailed = false;
  bool _signingOut = false;

  @override
  void initState() {
    super.initState();
    _api = context.read<ApiClient?>();
    _simulation = _api == null;
    if (!_simulation) _refresh();
  }

  Map<String, dynamic> _data(Map<String, dynamic> response) {
    final data = response['data'];
    if (response['success'] != true || data is! Map<String, dynamic>) {
      throw const FormatException('Invalid profile response.');
    }
    return data;
  }

  Future<void> _refresh() async {
    if (_simulation) {
      await context.read<ProfileController>().refreshProfile();
      return;
    }
    if (_loading) return;
    final api = _api!;
    final repository = context.read<EmergencyRepository?>();
    setState(() {
      _loading = true;
      _loadFailed = false;
      _reports = null;
      _rank = '—';
    });

    Future<void> load<T>(
      Future<T> Function() request,
      void Function(T) apply,
    ) async {
      try {
        final value = await request();
        if (mounted) setState(() => apply(value));
      } catch (_) {
        if (mounted) setState(() => _loadFailed = true);
      }
    }

    await Future.wait([
      load(
        () async {
          final data = _data(await api.get('/api/v1/auth/profile'));
          return (
            name: data['displayName'] as String?,
            email: data['maskedEmail'] as String?,
          );
        },
        (identity) {
          _displayName = identity.name;
          _maskedEmail = identity.email;
        },
      ),
      load(context.read<CitizenWallet>().refresh, (_) {}),
      if (repository != null)
        load(() async {
          if (api.isSimulatedOffline || api.authToken == null) {
            throw const NetworkException('A connection is required.');
          }
          final reports = repository is RemoteEmergencyRepository
              ? await repository.getMyReports(requireServerResult: true)
              : await repository.getMyReports();
          return reports
              .where(
                (report) => report.syncState == SyncState.serverAcknowledged,
              )
              .map((report) => report.clientReportId)
              .toSet()
              .length;
        }, (count) => _reports = count),
      load(() async {
        final data = _data(await api.get('/api/v1/community/leaderboard'));
        if (data['optedIn'] == false) return 'Private';
        final alias = data['ownAlias'] as String;
        for (final row in data['items'] as List) {
          if (row['alias'] == alias) return '#${row['rank'] as int}';
        }
        return 'Not listed';
      }, (rank) => _rank = rank),
    ]);
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _openRoute(String route) async {
    await Navigator.pushNamed(context, route);
    if (mounted && route != '/map') await _refresh();
  }

  Future<void> _openPage(Widget page, {bool refresh = false}) async {
    await Navigator.push<void>(
      context,
      MaterialPageRoute(builder: (_) => page),
    );
    if (mounted && refresh) await _refresh();
  }

  void _back() {
    final navigator = Navigator.of(context);
    if (navigator.canPop()) {
      navigator.pop();
    } else {
      navigator.pushReplacementNamed('/');
    }
  }

  Future<void> _account() async {
    if (_api case final ApiClient api) {
      await _openPage(CitizenProfile(api: api), refresh: true);
      return;
    }
    final demo = context.read<ProfileController>();
    await _openPage(SimulationAccount(controller: demo));
  }

  Future<void> _logout(CitizenSession? session) async {
    if (_signingOut) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(session == null ? 'Exit profile?' : 'Log out?'),
        content: Text(
          session == null
              ? 'Return to the simulation home screen.'
              : 'Sign out of your citizen account on this device?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(session == null ? 'Exit' : 'Log Out'),
          ),
        ],
      ),
    );
    if (!mounted || confirmed != true) return;
    if (session == null) {
      Navigator.popUntil(context, (route) => route.isFirst);
      return;
    }
    setState(() => _signingOut = true);
    final error = await session.signOut();
    if (!mounted) return;
    setState(() => _signingOut = false);
    if (error != null) _notice(error);
  }

  void _notice(String message) => ScaffoldMessenger.of(
    context,
  ).showSnackBar(SnackBar(content: Text(message)));

  @override
  Widget build(BuildContext context) {
    final demo = _simulation ? context.watch<ProfileController?>() : null;
    final session = context.read<CitizenSession?>();
    final location = MaterialLocalizations.of(context);
    String number(int? value) =>
        value == null ? '—' : location.formatDecimal(value);
    final wallet = context.watch<CitizenWallet?>();
    final isDemo = _simulation || const bool.fromEnvironment('RESQ_LOCAL_DEMO');
    final name =
        demo?.userProfile.fullName ??
        _displayName ??
        (isDemo ? 'Exercise Citizen' : 'Citizen');
    final email = citizenEmailLabel(demo?.userProfile.email ?? _maskedEmail);

    final type = Theme.of(context).textTheme;

    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: const Text('Profile'),
        onBack: _back,
        actions: [
          CitizenHeaderButton(
            icon: Icons.settings_rounded,
            tooltip: 'Settings',
            onPressed: () => _openRoute('/settings'),
          ),
        ],
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 600),
          child: RefreshIndicator(
            onRefresh: _refresh,
            color: _blue,
            child: ListView(
              padding: CitizenScaffold.pageInsets,
              physics: const AlwaysScrollableScrollPhysics(),
              children: [
                Text(
                  name,
                  textAlign: TextAlign.center,
                  style: type.headlineSmall?.copyWith(color: _ink),
                ),
                if (email != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(
                      email,
                      textAlign: TextAlign.center,
                      style: type.bodyLarge?.copyWith(color: _muted),
                    ),
                  ),
                if (_simulation)
                  const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: Text('Simulation', textAlign: TextAlign.center),
                  ),
                const SizedBox(height: 14),
                if (_loading) const LinearProgressIndicator(minHeight: 2),
                if (_loadFailed)
                  Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'Some profile details are unavailable.',
                          style: TextStyle(color: _muted),
                        ),
                      ),
                      TextButton(
                        onPressed: _refresh,
                        child: const Text('Retry'),
                      ),
                    ],
                  ),
                _panel(
                  IntrinsicHeight(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _stat(
                          Icons.description_rounded,
                          const Color(0xFF167354),
                          number(demo?.stats.reportsSubmitted ?? _reports),
                          'Reports',
                          () => _openRoute('/my_reports'),
                        ),
                        const VerticalDivider(
                          width: 1,
                          indent: 13,
                          endIndent: 13,
                          color: _line,
                        ),
                        _stat(
                          Icons.star_rounded,
                          const Color(0xFFA35A05),
                          number(
                            demo?.wallet.totalPoints ?? wallet?.availablePoints,
                          ),
                          'Points',
                          () => _openRoute('/reward_history'),
                        ),
                        const VerticalDivider(
                          width: 1,
                          indent: 13,
                          endIndent: 13,
                          color: _line,
                        ),
                        _stat(
                          Icons.emoji_events_rounded,
                          const Color(0xFF98631E),
                          _rank,
                          'Rank',
                          () => _openRoute(
                            _simulation ? '/reward_history' : '/leaderboard',
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                _panel(
                  Column(
                    children: [
                      _menu(
                        Icons.person_rounded,
                        const Color(0xFF536576),
                        'My Account',
                        _account,
                      ),
                      _divider,
                      _menu(
                        Icons.bar_chart_rounded,
                        const Color(0xFF6B4E99),
                        'My Activity',
                        () => _openPage(const ProfileActivity(), refresh: true),
                      ),
                      _divider,
                      _menu(
                        Icons.account_balance_wallet_rounded,
                        const Color(0xFF167354),
                        'My Wallet',
                        () => _openRoute('/reward_history'),
                      ),
                      _divider,
                      _menu(
                        Icons.notifications_rounded,
                        const Color(0xFFA35A05),
                        'Notifications',
                        () => _openPage(
                          ProfileNotifications(connected: !_simulation),
                        ),
                      ),
                      _divider,
                      _menu(
                        Icons.verified_user_rounded,
                        const Color(0xFF087475),
                        'Security & Privacy',
                        () => _openPage(
                          ProfileSecurity(api: _api),
                          refresh: true,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                OutlinedButton.icon(
                  onPressed: _signingOut || (_api != null && session == null)
                      ? null
                      : () => _logout(session),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: _red,
                    backgroundColor: const Color(0xFFFDEBF0),
                    side: const BorderSide(color: _red),
                    minimumSize: const Size.fromHeight(46),
                  ),
                  icon: const Icon(Icons.logout_rounded),
                  label: Text(_simulation ? 'Exit Profile' : 'Log Out'),
                ),
              ],
            ),
          ),
        ),
      ),
      bottomNavigationBar: const CitizenNavigation(
        current: CitizenDestination.profile,
      ),
    );
  }

  Widget _panel(Widget child) => DecoratedBox(
    decoration: BoxDecoration(
      color: const Color(0xFFFCFDFF),
      borderRadius: BorderRadius.circular(20),
      boxShadow: const [
        BoxShadow(
          color: Color(0x2673A5E9),
          blurRadius: 11,
          offset: Offset(0, 5),
        ),
      ],
    ),
    child: Material(
      type: MaterialType.transparency,
      borderRadius: BorderRadius.circular(20),
      clipBehavior: Clip.antiAlias,
      child: child,
    ),
  );

  Widget _stat(
    IconData icon,
    Color color,
    String value,
    String label,
    VoidCallback onTap,
  ) => Expanded(
    child: InkWell(
      onTap: onTap,
      child: Builder(
        builder: (context) {
          final type = Theme.of(context).textTheme;
          return Padding(
            padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(icon, color: color, size: 24),
                const SizedBox(height: 2),
                Text(
                  value,
                  textAlign: TextAlign.center,
                  style: type.titleLarge?.copyWith(color: _ink),
                ),
                Text(
                  label,
                  textAlign: TextAlign.center,
                  style: type.bodyMedium?.copyWith(color: _muted),
                ),
              ],
            ),
          );
        },
      ),
    ),
  );

  static const _divider = Divider(
    height: 1,
    indent: 18,
    endIndent: 18,
    color: _line,
  );

  Widget _menu(IconData icon, Color color, String label, VoidCallback onTap) =>
      ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 18),
        minTileHeight: 49,
        leading: CircleAvatar(
          radius: 18,
          backgroundColor: color.withValues(alpha: .11),
          foregroundColor: color,
          child: Icon(icon, size: 20),
        ),
        title: Text(label),
        trailing: const Icon(Icons.chevron_right_rounded, color: _muted),
        onTap: onTap,
      );
}

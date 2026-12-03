import 'dart:async';

import '../../core/widgets/citizen_scaffold.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../data/local/protected_report_store.dart';
import '../../data/remote/api_client.dart';
import '../../services/android_relay_discovery.dart';
import '../../services/offline_relay.dart';
import 'citizen_credential_store.dart';

class OfflineRelayScreen extends StatefulWidget {
  const OfflineRelayScreen({super.key, required this.store, required this.api});
  final ProtectedReportStore store;
  final ApiClient api;

  @override
  State<OfflineRelayScreen> createState() => _OfflineRelayScreenState();
}

class _OfflineRelayScreenState extends State<OfflineRelayScreen>
    with WidgetsBindingObserver {
  final _discovery = const AndroidRelayDiscovery();
  final _enrollmentId = TextEditingController();
  late final _relay = OfflineRelay(
    widget.store,
    widget.api,
    CitizenCredentialStore.platform('${widget.store.account}/relay-signing')!,
  );
  AndroidRelayRadio _radio = AndroidRelayRadio.bluetoothLe;
  Timer? _timer;
  bool _enabled = false;
  bool _busy = false;
  bool _listening = false;
  bool _stepBusy = false;
  DateTime _nextScan = DateTime.fromMillisecondsSinceEpoch(0);
  String? _identity;
  String? _activeAddress;
  final _connecting = Stopwatch();
  String _status = 'Restore a cached enrollment or enroll this device online.';
  List<Map<String, Object?>> _peers = [];
  List<Map<String, dynamic>> _receipts = [];
  String? _queueLabel;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) => _restore());
  }

  Future<void> _restore() async {
    await _action(() async {
      if (await _relay.restore()) {
        _status =
            'Enrollment restored. Local SOS reports are retained independently.';
        await _refreshReceipts();
      }
    });
  }

  Future<void> _refreshReceipts() async {
    final receipts = await widget.store.relayReceipts();
    _receipts = receipts
        .where((record) => (record['receipt'] as List)[2] == _relay.device)
        .toList();
    final state = await _relay.queueSummary();
    _queueLabel =
        '${state.local} local SOS waiting · ${state.stored} peer records stored · '
        '${state.expired} expired · ${state.retrying} gateway retries · ${state.rejected} rejected';
  }

  Future<void> _action(Future<void> Function() job) async {
    if (!mounted || _busy) return;
    setState(() => _busy = true);
    try {
      await job();
    } on PlatformException catch (error) {
      _status =
          error.message ??
          'Radio operation failed. No new peer receipt confirmed.';
    } on FormatException catch (error) {
      _status = error.message;
    } catch (_) {
      _status =
          'Relay operation could not be confirmed. Check enrollment, storage and connectivity.';
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _start() async {
    await _action(() async {
      await _refreshReceipts();
      if (!await _discovery.requestPermissions(_radio)) {
        _status = 'Radio permission requested. Enable it and start again.';
        return;
      }
      if (!mounted) return;
      _discovery.onFrame((frame) async {
        if (!_enabled || !mounted) {
          throw const FormatException('Relay is paused.');
        }
        final result = await _relay.receive(frame);
        await _refreshReceipts();
        if (mounted && _relay.lastMessage != null) {
          setState(() => _status = _relay.lastMessage!);
        }
        return result;
      });
      _enabled = true;
      try {
        _listening = true;
        await _discovery.start(_radio);
      } catch (_) {
        _stop();
        rethrow;
      }
      if (!mounted || !_enabled) return;
      _status = 'Listening. Waiting for an enrolled peer.';
      _nextScan = DateTime.now().add(const Duration(seconds: 16));
      _timer?.cancel();
      _timer = Timer.periodic(const Duration(seconds: 4), (_) => _tick());
    });
  }

  Future<void> _tick() async {
    if (!_enabled || _busy || _stepBusy || !mounted) return;
    _stepBusy = true;
    try {
      if (await _discovery.canExchange(_radio)) {
        if (mounted) {
          setState(
            () => _status =
                'Peer connected. Authenticating and exchanging frames…',
          );
        }
        await _relay.exchange((bytes) => _discovery.exchange(_radio, bytes));
        if (mounted) {
          setState(
            () => _status =
                _relay.lastMessage ??
                'Enrolled peer authenticated. Waiting for SOS.',
          );
        }
      } else if (_activeAddress == null ||
          _connecting.elapsed >= const Duration(seconds: 18)) {
        _activeAddress = null;
        _peers = await _discovery.candidates(_radio);
        if (_radio == AndroidRelayRadio.bluetoothLe &&
            DateTime.now().isAfter(_nextScan)) {
          await _discovery.start(_radio);
          _nextScan = DateTime.now().add(const Duration(seconds: 16));
        }
      }
      if (_enabled) {
        await _relay.syncGateway();
        await _refreshReceipts();
      }
      if (mounted && _enabled) {
        setState(() {
          if (_relay.lastMessage != null) _status = _relay.lastMessage!;
        });
      }
    } catch (_) {
      _activeAddress = null;
      if (mounted && _enabled) {
        setState(
          () => _status =
              'Transfer interrupted or rejected. No new peer receipt confirmed.',
        );
      }
      if (_enabled && _radio == AndroidRelayRadio.bluetoothLe) {
        try {
          await _discovery.start(_radio);
        } catch (_) {
          /* Retry after user restarts. */
        }
      }
    } finally {
      _stepBusy = false;
    }
  }

  Future<void> _connect(String address) async {
    await _action(() async {
      if (_stepBusy) return;
      await _discovery.connect(_radio, address);
      _activeAddress = address;
      _connecting
        ..reset()
        ..start();
      _status = 'Peer discovered. Connecting; no SOS receipt confirmed.';
    });
  }

  void _stop() {
    _timer?.cancel();
    _enabled = false;
    _activeAddress = null;
    _connecting.stop();
    _peers = [];
    if (_listening) {
      _listening = false;
      _discovery.onFrame(null);
      unawaited(_discovery.stop(_radio).catchError((Object _) {}));
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.detached ||
        state == AppLifecycleState.hidden) {
      _stop();
      if (mounted) {
        setState(() => _status = 'Relay paused. Saved records are retained.');
      }
    }
  }

  @override
  void dispose() {
    _stop();
    WidgetsBinding.instance.removeObserver(this);
    _enrollmentId.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(title: const Text('Offline SOS relay')),
    body: ListView(
      padding: CitizenScaffold.pageInsets,
      children: [
        const Text(
          'Keep this screen open to exchange encrypted SOS records. Peer storage and backend receipt are separate.',
        ),
        Semantics(
          liveRegion: true,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 16),
            child: Text(_status),
          ),
        ),
        if (!_enabled && widget.api.authToken != null) ...[
          OutlinedButton(
            onPressed: _busy
                ? null
                : () => _action(() async {
                    _identity = await _relay.publicIdentity();
                  }),
            child: const Text('Show enrollment public key'),
          ),
          if (_identity != null) SelectableText(_identity!),
          TextField(
            controller: _enrollmentId,
            decoration: const InputDecoration(labelText: 'Managed device ID'),
          ),
          OutlinedButton(
            onPressed: _busy
                ? null
                : () => _action(() async {
                    await _relay.enroll(_enrollmentId.text.trim());
                    _status = 'Device enrolled. Choose a radio.';
                  }),
            child: const Text('Load managed enrollment'),
          ),
        ],
        if (_relay.device != null) ...[
          if (_queueLabel case final summary?) Text(summary),
          DropdownButton<AndroidRelayRadio>(
            value: _radio,
            onChanged: _enabled || _busy
                ? null
                : (radio) => setState(() => _radio = radio!),
            items: const [
              DropdownMenuItem(
                value: AndroidRelayRadio.bluetoothLe,
                child: Text('Bluetooth LE'),
              ),
              DropdownMenuItem(
                value: AndroidRelayRadio.wifiDirect,
                child: Text('Wi-Fi Direct'),
              ),
            ],
          ),
          if (!_enabled && _relay.canSync)
            OutlinedButton(
              onPressed: _busy
                  ? null
                  : () => _action(() async {
                      await _relay.syncGateway();
                      await _refreshReceipts();
                      _status =
                          _relay.lastMessage ??
                          'No eligible queued relay is ready to synchronize.';
                    }),
              child: const Text('Sync saved relays'),
            ),
          if (!_enabled)
            FilledButton(
              onPressed: _busy ? null : _start,
              child: const Text('Start listening'),
            )
          else
            OutlinedButton(
              onPressed: () => setState(() {
                _stop();
                _status = 'Relay paused. Saved records are retained.';
              }),
              child: const Text('Stop relay'),
            ),
          for (var i = 0; i < _peers.length; i++)
            if (_peers[i]['address'] case final String address)
              ListTile(
                title: Text('Discovered radio peer ${i + 1}'),
                subtitle: const Text('Enrollment is checked during exchange.'),
                trailing: TextButton(
                  onPressed: _busy ? null : () => _connect(address),
                  child: const Text('Connect'),
                ),
              ),
          for (final record in _receipts)
            ListTile(
              title: const Text('Backend receipt committed'),
              subtitle: Text('SOS ${(record['receipt'] as List)[3]}'),
            ),
          if (_receipts.isEmpty)
            const Text(
              'No signed backend receipts have arrived for this device.',
            ),
        ],
      ],
    ),
  );
}

import 'dart:convert';
import 'dart:typed_data';

import 'package:cryptography/cryptography.dart';
import 'package:uuid/uuid.dart';

import '../data/local/protected_report_store.dart';
import '../data/remote/api_client.dart';
import '../data/remote/remote_emergency_repository.dart';
import '../features/settings/citizen_credential_store.dart';
import '../models/sync_state.dart';
import 'relay_envelope.dart';

Uint8List relayJson(Object? value) =>
    Uint8List.fromList(utf8.encode(jsonEncode(value)));
Uint8List relayBytes(String value) =>
    base64Url.decode(base64Url.normalize(value));
String relayKey(List<int> bytes) => base64Url.encode(bytes).replaceAll('=', '');

class OfflineRelay {
  OfflineRelay(this.store, this.api, this.vault, {this.elapsedOverride});
  final ProtectedReportStore store;
  final ApiClient api;
  final CitizenCredentialStore vault;
  final Duration Function()? elapsedOverride;

  static const maxFrame = 32768;
  static final _signer = Ed25519();
  static final _device = RegExp(r'^[A-Za-z0-9_-]{1,64}$');
  static final _id = RegExp(r'^[a-f0-9-]{36}$');
  final _clock = Stopwatch();
  final _offered = <String, Set<String>>{};
  final _pendingOffers = <String, (String, String, DateTime)>{};
  KeyPair? _key;
  Map<String, dynamic>? _enrollment;
  int _anchor = 0;
  String? lastMessage;
  String? get device => _enrollment?['device'] as String?;
  bool get canSync => _enrollment?['gateway'] == true;

  Future<String> publicIdentity() async {
    if (_key == null) {
      var seed = await vault.read();
      if (seed == null) {
        final generated = await _signer.newKeyPair();
        seed = relayKey(await generated.extractPrivateKeyBytes());
        await vault.write(seed);
      }
      _key = await _signer.newKeyPairFromSeed(relayBytes(seed));
    }
    return relayKey((await _key!.extractPublicKey() as SimplePublicKey).bytes);
  }

  Future<void> enroll(String id) async {
    if (!_device.hasMatch(id)) {
      throw const FormatException('Invalid enrollment ID.');
    }
    final identity = await publicIdentity();
    final response = await api.get('/api/v1/relay/enrollment/$id');
    final data = response['data'];
    if (response['success'] != true ||
        data is! Map<String, dynamic> ||
        data['device'] != id ||
        data['peers'] is! Map ||
        relayKey(relayBytes(data['peers'][id] as String)) != identity ||
        data['serverTime'] is! int) {
      throw const FormatException(
        'This credential does not match the managed enrollment.',
      );
    }
    await store.saveRelayEnrollment(data);
    _activate(data, data['serverTime'] as int);
  }

  Future<bool> restore() async {
    final data = await store.relayEnrollment();
    if (data == null) return false;
    final identity = await publicIdentity();
    if (relayKey(relayBytes(data['peers'][data['device']] as String)) !=
        identity) {
      return false;
    }
    final wall = DateTime.now().millisecondsSinceEpoch;
    final minimum = data['lastClock'] as int? ?? data['serverTime'] as int;
    if (wall < minimum) {
      throw const FormatException(
        'Clock could not be verified. Refresh enrollment online.',
      );
    }
    _activate(data, wall);
    await _time();
    return true;
  }

  void _activate(Map<String, dynamic> data, int time) {
    _enrollment = data;
    _anchor = time;
    _clock
      ..reset()
      ..start();
  }

  Future<DateTime> _time() async {
    final data = _enrollment;
    if (data == null) {
      throw const FormatException('Managed enrollment is required.');
    }
    final now = DateTime.fromMillisecondsSinceEpoch(
      _anchor + (elapsedOverride?.call() ?? _clock.elapsed).inMilliseconds,
      isUtc: true,
    );
    if (!now.isBefore(DateTime.parse(data['expiresAt'] as String))) {
      throw const FormatException(
        'Managed enrollment expired. Refresh online.',
      );
    }
    // Store a monotonic high-water mark for the next process. This is not a
    // substitute for a trusted hardware clock across an offline reboot.
    final minute = now.millisecondsSinceEpoch ~/ 60000 * 60000;
    if (minute > (data['lastClock'] as int? ?? 0)) {
      data['lastClock'] = minute;
      await store.saveRelayEnrollment(data);
    }
    return now;
  }

  SimplePublicKey? _peer(String id) {
    final raw = (_enrollment?['peers'] as Map?)?[id];
    if (raw is! String) return null;
    return SimplePublicKey(relayBytes(raw), type: KeyPairType.ed25519);
  }

  Future<Uint8List> _frame(
    String kind,
    String nonce,
    String target,
    Object? body,
  ) async {
    final payload = ['resq-peer-v1', kind, nonce, device!, target, body];
    final signature = await _signer.sign(relayJson(payload), keyPair: _key!);
    final wire = relayJson([payload, relayKey(signature.bytes)]);
    if (wire.length > maxFrame) {
      throw const FormatException('Relay frame is too large.');
    }
    return wire;
  }

  Future<List<dynamic>> _verifyFrame(Uint8List bytes) async {
    if (bytes.isEmpty || bytes.length > maxFrame) {
      throw const FormatException('Invalid frame.');
    }
    final frame = jsonDecode(utf8.decode(bytes));
    if (frame is! List ||
        frame.length != 2 ||
        frame[0] is! List ||
        frame[1] is! String) {
      throw const FormatException('Invalid frame.');
    }
    final fields = frame[0] as List;
    if (fields.length != 6 ||
        fields[0] != 'resq-peer-v1' ||
        fields[1] is! String ||
        fields[2] is! String ||
        !_id.hasMatch(fields[2] as String) ||
        fields[3] is! String ||
        (fields[4] != device && !(fields[1] == 'HELLO' && fields[4] == '')) ||
        fields[3] == device) {
      throw const FormatException('Invalid frame identity.');
    }
    final key = _peer(fields[3] as String);
    if (key == null ||
        !await _signer.verify(
          relayJson(fields),
          signature: Signature(relayBytes(frame[1] as String), publicKey: key),
        )) {
      throw const FormatException('Peer authentication failed.');
    }
    return fields;
  }

  Future<RelayEnvelope> _verifyEnvelope(
    String encoded,
    String peer,
    DateTime now,
  ) => RelayEnvelope.verify(
    relayBytes(encoded),
    peer: peer,
    localDevice: device!,
    gatewayId: _enrollment!['gatewayId'] as String,
    trustedTime: now,
    enrolledSigningKey: (id) async => _peer(id),
  );

  Future<String> _accept(List<dynamic> item, String peer, DateTime now) async {
    if (item.length == 2 && item[0] == 'SOS' && item[1] is String) {
      final envelope = await _verifyEnvelope(item[1] as String, peer, now);
      await store.retainVerifiedRelay(envelope, now);
      lastMessage =
          'Validated SOS stored on this device. Server delivery is unconfirmed.';
      return envelope.messageId;
    }
    if (item.length == 3 &&
        item[0] == 'RECEIPT' &&
        item[1] is List &&
        item[2] is String) {
      return _acceptReceipt(item[1] as List, item[2] as String, now);
    }
    throw const FormatException('Unsupported relay content.');
  }

  Future<String> _acceptReceipt(
    List<dynamic> fields,
    String signature,
    DateTime now,
  ) async {
    if (fields.length != 6 ||
        fields[0] != 'resq-relay-receipt-v1' ||
        fields[1] != _enrollment!['gatewayId'] ||
        fields[2] is! String ||
        _peer(fields[2] as String) == null ||
        fields[3] is! String ||
        !_id.hasMatch(fields[3] as String) ||
        fields[4] is! String ||
        !_id.hasMatch(fields[4] as String) ||
        fields[5] is! String) {
      throw const FormatException('Invalid server receipt.');
    }
    final received = DateTime.tryParse(fields[5] as String);
    if (received == null ||
        received.isAfter(now.add(const Duration(minutes: 2))) ||
        now.difference(received) > const Duration(hours: 24)) {
      throw const FormatException(
        'Server receipt is outside the relay window.',
      );
    }
    final key = SimplePublicKey(
      relayBytes(_enrollment!['receiptKey'] as String),
      type: KeyPairType.ed25519,
    );
    if (!await _signer.verify(
      relayJson(fields),
      signature: Signature(relayBytes(signature), publicKey: key),
    )) {
      throw const FormatException('Server receipt signature is invalid.');
    }
    final id = fields[3] as String;
    await store.retainRelayReceipt(id, fields, signature);
    if (fields[2] == device) {
      lastMessage = 'Server receipt committed for SOS $id.';
    }
    return id;
  }

  Future<void> _prepareOrigins(DateTime now) async {
    final receipts = await store.relayReceipts();
    final received = {
      for (final record in receipts) (record['receipt'] as List)[3],
    };
    final tracked = await store.relayRecords();
    final existing = {
      for (final record in tracked) _header(record['wire'] as String)[1],
    };
    for (final report in await store.loadReports()) {
      if (!report.isQuickSos ||
          report.syncState == SyncState.serverAcknowledged ||
          report.syncState == SyncState.failedPermanently ||
          received.contains(report.clientReportId) ||
          existing.contains(report.clientReportId) ||
          report.createdAt.isAfter(now) ||
          now.difference(report.createdAt) >= const Duration(hours: 24)) {
        continue;
      }
      final wire = await RelayEnvelope.create(
        messageId: report.clientReportId,
        origin: device!,
        signingKey: _key!,
        gatewayId: _enrollment!['gatewayId'] as String,
        gatewayKey: SimplePublicKey(
          relayBytes(_enrollment!['gatewayKey'] as String),
          type: KeyPairType.x25519,
        ),
        trustedTime: report.createdAt,
        minimizedSos: relayJson(
          RemoteEmergencyRepository.reportPayload(report),
        ),
      );
      await store.retainOriginRelay(
        report.clientReportId,
        wire,
        report.createdAt.add(const Duration(hours: 24)),
      );
    }
  }

  List<dynamic> _header(String wire) =>
      jsonDecode(utf8.decode(relayBytes(wire))) as List;

  Future<Iterable<(String, List<Object?>)>> _outgoing(
    String peer,
    DateTime now,
  ) async {
    await _prepareOrigins(now);
    final receipts = await store.relayReceipts();
    final received = <Object?>{};
    final outgoing = <(String, List<Object?>)>[];
    for (final record in receipts) {
      final fields = record['receipt'] as List;
      final time = DateTime.parse(fields[5] as String);
      if (now.difference(time) > const Duration(hours: 24)) continue;
      received.add(fields[3]);
      outgoing.add((
        'receipt/${fields[3]}',
        ['RECEIPT', fields, record['signature']],
      ));
    }
    final acknowledged = <String>{
      for (final report in await store.loadReports())
        if (report.syncState == SyncState.serverAcknowledged)
          report.clientReportId,
    };
    for (final record in await store.relayRecords()) {
      if (!now.isBefore(DateTime.parse(record['expiresAt'] as String)) ||
          record['relayState'] == 'REJECTED') {
        continue;
      }
      final wire = record['wire'] as String;
      final header = _header(wire);
      final id = header[1] as String;
      final hops = (header[7] as List).map((hop) => (hop as List)[0]).toList();
      if (received.contains(id) ||
          acknowledged.contains(id) ||
          hops.contains(peer)) {
        continue;
      }
      if (hops.last == device) {
        outgoing.add((id, ['SOS', wire]));
      } else if (hops.length < RelayEnvelope.maxHops) {
        final saved = await _verifyEnvelope(wire, hops.last as String, now);
        final next = await saved.forward(
          localDevice: device!,
          signingKey: _key!,
          trustedTime: now,
        );
        outgoing.add((id, ['SOS', relayKey(next)]));
      }
    }
    final seen = _offered[peer] ?? const <String>{};
    return outgoing.where((item) => !seen.contains(item.$1));
  }

  Future<Uint8List> receive(Uint8List bytes) async {
    final now = await _time();
    final fields = await _verifyFrame(bytes);
    final kind = fields[1] as String;
    final nonce = fields[2] as String;
    final sender = fields[3] as String;
    if (kind == 'HELLO') return _frame('HELLO_OK', nonce, sender, null);
    if (kind == 'PUSH') {
      final body = fields[5] as List;
      final id = await _accept(body, sender, now);
      return _frame(
        'STORED',
        nonce,
        sender,
        body.first == 'RECEIPT' ? 'receipt/$id' : id,
      );
    }
    if (kind == 'PULL') {
      final item = (await _outgoing(sender, now)).firstOrNull;
      if (item != null) {
        _pendingOffers[sender] = (nonce, item.$1, now);
      } else {
        _pendingOffers.remove(sender);
      }
      return _frame('OFFER', nonce, sender, item?.$2);
    }
    if (kind == 'ACCEPTED' && fields[5] is List) {
      final claim = fields[5] as List;
      final pending = _pendingOffers[sender];
      if (claim.length != 2 ||
          pending == null ||
          claim[0] != pending.$1 ||
          claim[1] != pending.$2 ||
          now.difference(pending.$3) > const Duration(minutes: 3)) {
        throw const FormatException(
          'Acknowledgement does not match an active offer.',
        );
      }
      _pendingOffers.remove(sender);
      (_offered[sender] ??= {}).add(pending.$2);
      lastMessage = 'Forwarded. Enrolled peer confirmed local persistence.';
      return _frame('ACK_OK', nonce, sender, null);
    }
    throw const FormatException('Unknown relay request.');
  }

  Future<void> exchange(Future<Uint8List> Function(Uint8List) transport) async {
    Future<List<dynamic>> request(
      String kind,
      String target,
      Object? data,
    ) async {
      final nonce = const Uuid().v4();
      final reply = await _verifyFrame(
        await transport(await _frame(kind, nonce, target, data)),
      );
      if (reply[2] != nonce || (target.isNotEmpty && reply[3] != target)) {
        throw const FormatException(
          'Relay response does not match this exchange.',
        );
      }
      return reply;
    }

    final now = await _time();
    final hello = await request('HELLO', '', null);
    if (hello[1] != 'HELLO_OK') {
      throw const FormatException('Peer handshake failed.');
    }
    final peer = hello[3] as String;
    final item = (await _outgoing(peer, now)).firstOrNull;
    if (item != null) {
      final reply = await request('PUSH', peer, item.$2);
      if (reply[1] != 'STORED' || reply[5] != item.$1) {
        throw const FormatException('Peer persistence was not confirmed.');
      }
      (_offered[peer] ??= {}).add(item.$1);
      lastMessage = 'Forwarded. Enrolled peer confirmed local persistence.';
    }
    final offered = await request('PULL', peer, null);
    if (offered[1] != 'OFFER') {
      throw const FormatException('Invalid peer offer.');
    }
    if (offered[5] is List) {
      final content = offered[5] as List;
      final id = await _accept(content, peer, await _time());
      final ack = await request('ACCEPTED', peer, [
        offered[2],
        content.first == 'RECEIPT' ? 'receipt/$id' : id,
      ]);
      if (ack[1] != 'ACK_OK') {
        throw const FormatException('Invalid receipt acknowledgement.');
      }
    }
  }

  Future<({int local, int stored, int expired, int retrying, int rejected})>
  queueSummary() async {
    final now = await _time();
    final committed = {
      for (final record in await store.relayReceipts())
        (record['receipt'] as List)[3],
    };
    final records = await store.relayRecords();
    final reports = await store.loadReports();
    return (
      local: reports
          .where(
            (report) =>
                report.isQuickSos &&
                report.syncState != SyncState.serverAcknowledged &&
                !committed.contains(report.clientReportId),
          )
          .length,
      stored: records
          .where(
            (record) =>
                record['origin'] != null &&
                now.isBefore(DateTime.parse(record['expiresAt'] as String)),
          )
          .length,
      expired: records
          .where(
            (record) =>
                !now.isBefore(DateTime.parse(record['expiresAt'] as String)),
          )
          .length,
      retrying: records
          .where(
            (record) =>
                record['relayState'] == 'RETRY_REQUIRED' &&
                !committed.contains(_header(record['wire'] as String)[1]),
          )
          .length,
      rejected: records
          .where((record) => record['relayState'] == 'REJECTED')
          .length,
    );
  }

  Future<void> syncGateway() async {
    if (!canSync || api.authToken == null) return;
    final now = await _time();
    await _prepareOrigins(now);
    final finalIds = {
      for (final record in await store.relayReceipts())
        (record['receipt'] as List)[3],
    };
    for (final record in await store.relayRecords()) {
      if (!now.isBefore(DateTime.parse(record['expiresAt'] as String))) {
        continue;
      }
      var wire = record['wire'] as String;
      final header = _header(wire);
      final id = header[1] as String;
      if (finalIds.contains(id) ||
          record['relayState'] == 'REJECTED' ||
          (record['relayNextAt'] as int) > now.millisecondsSinceEpoch) {
        continue;
      }
      var terminal = false;
      final last = ((header[7] as List).last as List).first as String;
      if (last != device) {
        final envelope = await _verifyEnvelope(wire, last, now);
        if (envelope.hops.length >= RelayEnvelope.maxHops) continue;
        wire = relayKey(
          await envelope.forward(
            localDevice: device!,
            signingKey: _key!,
            trustedTime: now,
          ),
        );
      }
      try {
        final result = await api.postWithMetadata(
          '/api/v1/relay/reports',
          body: {'device': device, 'envelope': wire},
        );
        final data = result.body?['data'];
        if (result.isSuccessful &&
            result.body?['success'] == true &&
            result.hasConsistentRequestId &&
            result.requestId != null &&
            data is Map &&
            data['receipt'] is List &&
            data['receipt'][3] == id) {
          await _acceptReceipt(
            data['receipt'] as List,
            data['signature'] as String,
            await _time(),
          );
          lastMessage = 'Gateway synchronized. Server receipt committed.';
          return;
        }
        terminal = result.statusCode == 400 || result.statusCode == 409;
        lastMessage = switch (result.statusCode) {
          400 || 409 =>
            'Relay rejected by the server. Original encrypted record retained.',
          401 || 403 =>
            'Gateway or origin authorization is unavailable. Encrypted record retained.',
          _ => 'Gateway retry required. Server receipt is unconfirmed.',
        };
      } catch (_) {
        lastMessage = 'Gateway retry required. Server receipt is unconfirmed.';
      }
      final count = (record['relayTries'] as int) + 1;
      await store.recordGatewayAttempt(
        record['rowId'] as String,
        count,
        now.add(Duration(seconds: 5 * (1 << count.clamp(0, 6)))),
        terminal: terminal,
      );
      return;
    }
  }
}

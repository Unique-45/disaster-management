import 'dart:convert';
import 'dart:typed_data';

import 'package:cryptography/cryptography.dart';

/// OD-05 wire validation shared by Android peer transports. The gateway payload
/// stays opaque to relay peers. Provisioning supplies trusted enrollment and time.
class RelayEnvelope {
  const RelayEnvelope._(
    this.messageId,
    this.expiresAt,
    this.hops,
    this.bytes,
    this.originFingerprint,
  );

  static const maxBytes = 16 * 1024;
  // The origin plus four forwarding signatures, including an enrolled gateway.
  static const maxHops = 5;
  static final _id = RegExp(r'^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$');
  static final _keyId = RegExp(r'^[A-Za-z0-9_-]{1,64}$');
  static final _signer = Ed25519();
  static final _exchange = X25519();
  static final _cipher = AesGcm.with256bits();

  final String messageId;
  final DateTime expiresAt;
  final List<String> hops;
  final Uint8List bytes;
  final String originFingerprint;

  static Future<Uint8List> create({
    required String messageId,
    required String origin,
    required KeyPair signingKey,
    required String gatewayId,
    required SimplePublicKey gatewayKey,
    required DateTime trustedTime,
    required Uint8List minimizedSos,
  }) async {
    if (!_id.hasMatch(messageId) ||
        !_keyId.hasMatch(origin) ||
        !_keyId.hasMatch(gatewayId) ||
        gatewayKey.type != KeyPairType.x25519 ||
        minimizedSos.isEmpty ||
        minimizedSos.length > maxBytes) {
      throw const FormatException('Invalid SOS relay input');
    }
    final created = trustedTime.millisecondsSinceEpoch;
    final expiry = trustedTime
        .add(const Duration(hours: 24))
        .millisecondsSinceEpoch;
    final ephemeral = await _exchange.newKeyPair();
    final publicKey = await ephemeral.extractPublicKey();
    final shared = await _exchange.sharedSecretKey(
      keyPair: ephemeral,
      remotePublicKey: gatewayKey,
    );
    final aad = utf8.encode(
      jsonEncode([
        'resq-relay-payload-v1',
        messageId,
        created,
        expiry,
        gatewayId,
        origin,
      ]),
    );
    final key = await Hkdf(
      hmac: Hmac.sha256(),
      outputLength: 32,
    ).deriveKey(secretKey: shared, info: aad);
    final box = await _cipher.encrypt(minimizedSos, secretKey: key, aad: aad);
    final header = [
      1,
      messageId,
      created,
      expiry,
      gatewayId,
      base64Url.encode([...publicKey.bytes, ...box.concatenation()]),
      origin,
    ];
    return _append(header, [], origin, signingKey);
  }

  Future<Uint8List> forward({
    required String localDevice,
    required KeyPair signingKey,
    required DateTime trustedTime,
  }) {
    if (hops.length >= maxHops ||
        !trustedTime.isBefore(expiresAt) ||
        !_keyId.hasMatch(localDevice) ||
        hops.contains(localDevice)) {
      throw const FormatException('Relay cannot be forwarded');
    }
    final envelope = jsonDecode(utf8.decode(bytes)) as List;
    return _append(
      envelope.take(7),
      envelope[7] as List,
      localDevice,
      signingKey,
    );
  }

  /// Called only by the enrolled gateway after transport and envelope checks.
  Future<List<int>> decryptAtGateway(KeyPair gatewayKey) async {
    final envelope = jsonDecode(utf8.decode(bytes)) as List;
    final sealed = base64Url.decode(envelope[5] as String);
    final senderKey = SimplePublicKey(
      sealed.sublist(0, 32),
      type: KeyPairType.x25519,
    );
    final shared = await _exchange.sharedSecretKey(
      keyPair: gatewayKey,
      remotePublicKey: senderKey,
    );
    final aad = utf8.encode(
      jsonEncode([
        'resq-relay-payload-v1',
        ...envelope.sublist(1, 5),
        envelope[6],
      ]),
    );
    final key = await Hkdf(
      hmac: Hmac.sha256(),
      outputLength: 32,
    ).deriveKey(secretKey: shared, info: aad);
    return _cipher.decrypt(
      SecretBox.fromConcatenation(
        sealed.sublist(32),
        nonceLength: 12,
        macLength: 16,
      ),
      secretKey: key,
      aad: aad,
    );
  }

  static Future<Uint8List> _append(
    Iterable<Object?> header,
    List chain,
    String device,
    KeyPair key,
  ) async {
    final signature = await _signer.sign(
      utf8.encode(jsonEncode(['resq-relay-v1', ...header, chain, device])),
      keyPair: key,
    );
    final wire = utf8.encode(
      jsonEncode([
        ...header,
        [
          ...chain,
          [device, base64Url.encode(signature.bytes)],
        ],
      ]),
    );
    if (wire.length > maxBytes) {
      throw const FormatException('Relay exceeds size limit');
    }
    return Uint8List.fromList(wire);
  }

  /// The caller supplies the authenticated immediate peer and the local device.
  /// The key resolver must exclude expired and revoked enrollments.
  static Future<RelayEnvelope> verify(
    Uint8List wire, {
    required String peer,
    required String localDevice,
    required String gatewayId,
    required DateTime? trustedTime,
    required Future<SimplePublicKey?> Function(String) enrolledSigningKey,
  }) async {
    if (wire.isEmpty || wire.length > maxBytes || trustedTime == null) {
      throw const FormatException(
        'Invalid relay size or unavailable trusted time',
      );
    }
    final snapshot = Uint8List.fromList(wire);
    final envelope = jsonDecode(utf8.decode(snapshot));
    if (envelope is! List || envelope.length != 8 || envelope[0] != 1) {
      throw const FormatException('Invalid relay envelope version');
    }
    final id = envelope[1];
    final created = envelope[2];
    final expiry = envelope[3];
    final gateway = envelope[4];
    final ciphertext = envelope[5];
    final origin = envelope[6];
    final chain = envelope[7];
    if (id is! String ||
        !_id.hasMatch(id) ||
        created is! int ||
        expiry is! int ||
        gateway is! String ||
        !_keyId.hasMatch(gateway) ||
        gateway != gatewayId ||
        ciphertext is! String ||
        base64Url.decode(ciphertext).length < 61 ||
        origin is! String ||
        !_keyId.hasMatch(origin) ||
        chain is! List ||
        chain.isEmpty ||
        chain.length > maxHops) {
      throw const FormatException('Invalid relay header');
    }
    final now = trustedTime.millisecondsSinceEpoch;
    if (created > now ||
        expiry <= now ||
        expiry <= created ||
        expiry - created > const Duration(hours: 24).inMilliseconds) {
      throw const FormatException('Relay expired or its clock is invalid');
    }
    final verified = <String>[];
    final prefix = <Object?>[];
    for (final step in chain) {
      if (step is! List ||
          step.length != 2 ||
          step[0] is! String ||
          step[1] is! String) {
        throw const FormatException('Invalid relay hop');
      }
      final keyId = step[0] as String;
      if (!_keyId.hasMatch(keyId) ||
          verified.contains(keyId) ||
          keyId == localDevice ||
          (verified.isEmpty && keyId != origin)) {
        throw const FormatException('Relay hop is repeated or out of order');
      }
      final key = await enrolledSigningKey(keyId);
      final signature = base64Url.decode(step[1] as String);
      final signed = utf8.encode(
        jsonEncode(['resq-relay-v1', ...envelope.take(7), prefix, keyId]),
      );
      if (key == null ||
          key.type != KeyPairType.ed25519 ||
          signature.length != 64 ||
          !await _signer.verify(
            signed,
            signature: Signature(signature, publicKey: key),
          )) {
        throw const FormatException('Relay hop signature is invalid');
      }
      prefix.add(step);
      verified.add(keyId);
    }
    if (verified.last != peer) {
      throw const FormatException(
        'Relay is from a different authenticated peer',
      );
    }
    final fingerprint = await Sha256().hash(
      utf8.encode(jsonEncode([...envelope.take(7), chain.first])),
    );
    return RelayEnvelope._(
      id,
      DateTime.fromMillisecondsSinceEpoch(expiry, isUtc: true),
      List.unmodifiable(verified),
      snapshot.asUnmodifiableView(),
      base64Url.encode(fingerprint.bytes),
    );
  }
}

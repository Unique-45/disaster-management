import 'dart:convert';
import 'dart:typed_data';
import 'dart:io';

import 'package:cryptography/cryptography.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/services/relay_envelope.dart';
import 'package:mobile_app/data/local/protected_report_store.dart';
import 'package:mobile_app/features/settings/citizen_credential_store.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

class FixtureVault implements CitizenCredentialStore {
  String? value;

  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String value) async => this.value = value;
  @override
  Future<void> delete() async => value = null;
}

void main() {
  test(
    'encrypted SOS keeps its signed identity and original expiry over three hops',
    () async {
      final now = DateTime.utc(2026, 12, 2);
      final keys = <String, KeyPair>{
        for (final name in ['first', 'second', 'third', 'fourth', 'gateway'])
          name: await Ed25519().newKeyPair(),
      };
      final gatewayKeys = await X25519().newKeyPair();
      final gateway = await gatewayKeys.extractPublicKey();
      const id = '04e74cd4-838c-47b1-9778-98d3f4537515';
      final wire = await RelayEnvelope.create(
        messageId: id,
        origin: 'first',
        signingKey: keys['first']!,
        gatewayId: 'gateway',
        gatewayKey: gateway,
        trustedTime: now,
        minimizedSos: Uint8List.fromList(utf8.encode('SOS fixture')),
      );
      expect(utf8.decode(wire), isNot(contains('SOS fixture')));
      Future<RelayEnvelope> verify(
        Uint8List bytes, {
        String peer = 'first',
        String local = 'second',
        DateTime? time,
        bool revoke = false,
        String gatewayId = 'gateway',
      }) => RelayEnvelope.verify(
        bytes,
        peer: peer,
        localDevice: local,
        gatewayId: gatewayId,
        trustedTime: time ?? now,
        enrolledSigningKey: (name) async => revoke
            ? null
            : await keys[name]?.extractPublicKey() as SimplePublicKey?,
      );
      final first = await verify(wire);
      final second = await verify(
        await first.forward(
          localDevice: 'second',
          signingKey: keys['second']!,
          trustedTime: now,
        ),
        peer: 'second',
        local: 'third',
      );
      final third = await verify(
        await second.forward(
          localDevice: 'third',
          signingKey: keys['third']!,
          trustedTime: now,
        ),
        peer: 'third',
        local: 'fourth',
      );
      expect(third.messageId, id);
      expect(third.hops, ['first', 'second', 'third']);
      expect(third.expiresAt, now.add(const Duration(hours: 24)));
      expect(
        utf8.decode(await third.decryptAtGateway(gatewayKeys)),
        'SOS fixture',
      );
      await expectLater(
        third.decryptAtGateway(await X25519().newKeyPair()),
        throwsA(isA<SecretBoxAuthenticationError>()),
      );
      sqfliteFfiInit();
      final directory = await Directory.systemTemp.createTemp(
        'resq-relay-test-',
      );
      addTearDown(() => directory.delete(recursive: true));
      final vault = FixtureVault();
      Future<ProtectedReportStore> open() => ProtectedReportStore.open(
        directory.path,
        'https://fixture.invalid',
        'citizen',
        keyStore: vault,
        factory: databaseFactoryFfi,
      );
      final store = await open();
      expect(await store.retainVerifiedRelay(first, now), isTrue);
      await store.db.close();
      final reopened = await open();
      addTearDown(reopened.db.close);
      expect(await reopened.retainVerifiedRelay(third, now), isFalse);
      final fourth = await verify(
        await third.forward(localDevice: 'fourth', signingKey: keys['fourth']!, trustedTime: now),
        peer: 'fourth', local: 'gateway',
      );
      final full = await verify(
        await fourth.forward(localDevice: 'gateway', signingKey: keys['gateway']!, trustedTime: now),
        peer: 'gateway', local: 'server',
      );
      expect(full.hops, ['first', 'second', 'third', 'fourth', 'gateway']);
      expect(() => full.forward(localDevice: 'sixth', signingKey: keys['third']!, trustedTime: now),
        throwsFormatException);
      await expectLater(verify(wire, peer: 'second'), throwsFormatException);
      await expectLater(verify(wire, local: 'first'), throwsFormatException);
      await expectLater(verify(wire, revoke: true), throwsFormatException);
      await expectLater(
        verify(wire, gatewayId: 'other'),
        throwsFormatException,
      );
      await expectLater(
        verify(wire, time: third.expiresAt),
        throwsFormatException,
      );
      final tampered = jsonDecode(utf8.decode(wire)) as List;
      tampered[5] = base64Url.encode(Uint8List(70));
      await expectLater(
        verify(Uint8List.fromList(utf8.encode(jsonEncode(tampered)))),
        throwsFormatException,
      );
      await expectLater(
        verify(Uint8List(RelayEnvelope.maxBytes + 1)),
        throwsFormatException,
      );
    },
  );
}

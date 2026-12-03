import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:cryptography/cryptography.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/local/protected_report_store.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/data/remote/remote_emergency_repository.dart';
import 'package:mobile_app/features/settings/citizen_credential_store.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/sync_state.dart';
import 'package:mobile_app/services/offline_relay.dart';
import 'package:mobile_app/services/relay_envelope.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

class MemoryVault implements CitizenCredentialStore {
  String? value;
  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String value) async => this.value = value;
  @override
  Future<void> delete() async => value = null;
}

typedef Peer = ({
  OfflineRelay relay,
  ProtectedReportStore store,
  ApiClient api,
  MemoryVault signing,
});

void main() {
  sqfliteFfiInit();
  const id = '04e74cd4-838c-47b1-9778-98d3f4537515';
  const incidentId = 'cb471d11-c4fe-430f-8542-909af8ff3560';
  final ed = Ed25519();

  for (final links in [1, 2, 3]) {
    test(
      'origin to ${links == 1 ? 'one' : links} intermediate peer(s) to gateway and signed receipt back',
      () async {
        final dir = await Directory.systemTemp.createTemp('resq-relay-host.');
        addTearDown(() => dir.delete(recursive: true));
        final now = DateTime.now().toUtc().subtract(const Duration(seconds: 2));
        final labels = [
          'origin',
          for (var index = 0; index < links; index++) 'peer$index',
          'gateway',
        ];
        final signing = <String, SimpleKeyPair>{};
        final peers = <String, String>{};
        for (final name in labels) {
          final key = await ed.newKeyPair();
          signing[name] = key;
          peers[name] = relayKey((await key.extractPublicKey()).bytes);
        }
        final x = await X25519().newKeyPair();
        final receipt = await ed.newKeyPair();
        final storeVaults = {for (final name in labels) name: MemoryVault()};
        var failed = true;
        var submissions = 0;
        var elapsed = Duration.zero;
        Future<Peer> make(
          String name, {
          MemoryVault? oldVault,
          bool reopen = false,
        }) async {
          final db = await ProtectedReportStore.open(
            dir.path,
            'fixture.invalid',
            name,
            factory: databaseFactoryFfi,
            keyStore: storeVaults[name],
          );
          final vault =
              oldVault ??
              (MemoryVault()
                ..value = relayKey(
                  await signing[name]!.extractPrivateKeyBytes(),
                ));
          final api = ApiClient(
            baseUrl: 'https://fixture.invalid',
            initialToken: 'fixture',
            client: MockClient((request) async {
              if (request.method == 'GET') {
                return http.Response(
                  jsonEncode({
                    'success': true,
                    'data': {
                      'device': name,
                      'gatewayId': 'test-gateway',
                      'gateway': name == 'gateway',
                      'gatewayKey': relayKey(
                        (await x.extractPublicKey()).bytes,
                      ),
                      'receiptKey': relayKey(
                        (await receipt.extractPublicKey()).bytes,
                      ),
                      'peers': peers,
                      'serverTime': now.millisecondsSinceEpoch + 1500,
                      'expiresAt': now
                          .add(const Duration(days: 2))
                          .toIso8601String(),
                    },
                  }),
                  200,
                );
              }
              submissions++;
              final input = jsonDecode(request.body) as Map;
              expect(input['device'], 'gateway');
              final envelope = await RelayEnvelope.verify(
                relayBytes(input['envelope'] as String),
                peer: 'gateway',
                localDevice: 'server',
                gatewayId: 'test-gateway',
                trustedTime: DateTime.now().add(elapsed),
                enrolledSigningKey: (name) async =>
                    signing[name]?.extractPublicKey(),
              );
              expect(envelope.hops, labels);
              final payload =
                  jsonDecode(utf8.decode(await envelope.decryptAtGateway(x)))
                      as Map;
              expect(payload['clientSubmissionId'], id);
              expect(payload['locationSource'], 'LOCATION_UNAVAILABLE');
              expect(payload['description'], 'Fixture distress');
              // Simulates loss of the reply after the gateway has sent the original ID.
              if (failed) {
                throw const SocketException('Fixture drops response.');
              }
              final fields = [
                'resq-relay-receipt-v1',
                'test-gateway',
                'origin',
                id,
                incidentId,
                now.toIso8601String(),
              ];
              final proof = await ed.sign(relayJson(fields), keyPair: receipt);
              return http.Response(
                jsonEncode({
                  'success': true,
                  'requestId': 'fixture',
                  'data': {
                    'receipt': fields,
                    'signature': relayKey(proof.bytes),
                  },
                }),
                200,
              );
            }),
          );
          final relay = OfflineRelay(
            db,
            api,
            vault,
            elapsedOverride: () => elapsed,
          );
          if (reopen) {
            expect(await relay.restore(), isTrue);
          } else {
            await relay.enroll(name);
          }
          return (relay: relay, api: api, store: db, signing: vault);
        }

        final network = <Peer>[for (final name in labels) await make(name)];
        await network.first.store.saveReports([
          EmergencyReport(
            clientReportId: id,
            type: EmergencyType.other,
            severity: Severity.unknown,
            description: 'Fixture distress',
            createdAt: now,
            updatedAt: now,
            isQuickSos: true,
            syncState: SyncState.pending,
            verificationStatus: VerificationStatus.unverified,
            incidentStatus: IncidentStatus.reported,
          ),
        ]);
        final myReports = RemoteEmergencyRepository(
          apiClient: network.first.api,
          localStore: network.first.store,
          requireAuthenticatedReceipt: true,
          isOnline: false,
        );
        addTearDown(myReports.dispose);
        expect(
          (await myReports.getMyReports()).single.syncState,
          SyncState.pending,
        );
        // A truncated exchange fails before persistence and the full exchange can be replayed.
        await expectLater(
          network[0].relay.exchange(
            (frame) => network[1].relay.receive(
              Uint8List.fromList(frame.take(8).toList()),
            ),
          ),
          throwsA(anything),
        );
        expect(await network[1].store.relayRecords(), isEmpty);
        for (var index = 1; index < network.length; index++) {
          // Alternate direction to exercise both PUSH and PULL.
          final previous = network[index - 1].relay;
          final next = network[index].relay;
          if (index.isOdd) {
            await previous.exchange(next.receive);
          } else {
            await next.exchange(previous.receive);
          }
          expect(await network[index].store.relayRecords(), hasLength(1));
        }
        await network[0].relay.exchange(network[1].relay.receive);
        expect(await network[1].store.relayRecords(), hasLength(1));
        expect(await network.first.store.relayReceipts(), isEmpty);

        await network.last.relay.syncGateway();
        expect(submissions, 1);
        expect(
          (await network.last.store.relayRecords()).single['relayState'],
          'RETRY_REQUIRED',
        );
        expect(await network.last.store.relayReceipts(), isEmpty);
        final gateway = network.removeLast();
        await gateway.store.db.close();
        gateway.api.dispose();
        final restarted = await make(
          'gateway',
          oldVault: gateway.signing,
          reopen: true,
        );
        network.add(restarted);
        await restarted.relay.syncGateway();
        expect(submissions, 1);
        failed = false;
        elapsed = const Duration(seconds: 20);
        await restarted.relay.syncGateway();
        expect(submissions, 2);
        expect(await restarted.store.relayReceipts(), hasLength(1));
        for (var index = network.length - 1; index > 0; index--) {
          await network[index].relay.exchange(network[index - 1].relay.receive);
        }
        expect(
          (await network.first.store.relayReceipts()).single['receipt'][3],
          id,
        );
        final received = (await myReports.getMyReports()).single;
        expect(received.syncState, SyncState.serverAcknowledged);
        expect(received.incidentId, incidentId);
        expect(received.serverReceivedAt, now.toIso8601String());
        expect(myReports.currentPendingSyncCount, 0);
        expect(
          (await myReports.getReportDetails(incidentId))?.clientReportId,
          id,
        );
        for (final entry in network) {
          entry.api.dispose();
          await entry.store.db.close();
        }
      },
    );
  }
}

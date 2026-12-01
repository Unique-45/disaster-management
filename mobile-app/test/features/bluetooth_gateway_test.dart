import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/services/bluetooth_gateway.dart';

void main() {
  testWidgets('stopped discovery produces no late simulated peer', (
    tester,
  ) async {
    final gateway = MockBluetoothGateway();
    final peers = <NearbyDevice>[];
    final states = <BluetoothConnectionState>[];
    gateway.nearbyDevices.listen(peers.addAll);
    gateway.stateStream.listen(states.add);
    addTearDown(gateway.dispose);

    await gateway.startDiscovery();
    await gateway.stopDiscovery();
    await tester.pump(const Duration(seconds: 1));

    expect(peers, isEmpty);
    expect(states, [
      BluetoothConnectionState.discovering,
      BluetoothConnectionState.idle,
    ]);
  });

  testWidgets('revoking permission cancels a pending simulated scan', (
    tester,
  ) async {
    final gateway = MockBluetoothGateway();
    final peers = <NearbyDevice>[];
    gateway.nearbyDevices.listen(peers.addAll);
    addTearDown(gateway.dispose);

    await gateway.startDiscovery();
    gateway.setAvailability(BluetoothAvailability.permissionNotGranted);
    await gateway.startDiscovery();
    await tester.pump(const Duration(seconds: 1));
    expect(peers, isEmpty);

    gateway.setAvailability(BluetoothAvailability.ready);
    await gateway.startDiscovery();
    await tester.pump(const Duration(seconds: 1));
    expect(peers, hasLength(1));
  });

  testWidgets('disposing a pending scan closes streams without a late event', (
    tester,
  ) async {
    final gateway = MockBluetoothGateway();
    final peers = <NearbyDevice>[];
    gateway.nearbyDevices.listen(peers.addAll);

    await gateway.startDiscovery();
    gateway.dispose();
    await gateway.startDiscovery();
    await tester.pump(const Duration(seconds: 1));

    expect(peers, isEmpty);
    expect(await gateway.getAvailability(), BluetoothAvailability.unsupported);
  });

  testWidgets('simulated SOS send emits no attempt or receipt', (tester) async {
    final gateway = MockBluetoothGateway();
    final states = <BluetoothConnectionState>[];
    final receipts = <ReceivedEmergencyMessage>[];
    gateway.stateStream.listen(states.add);
    gateway.receivedMessages.listen(receipts.add);
    addTearDown(gateway.dispose);
    final time = DateTime.utc(2026, 12, 2);

    final result = await gateway.sendEmergencyMessage(
      EmergencyReport(
        clientReportId: 'fixture-sos',
        type: EmergencyType.fire,
        severity: Severity.critical,
        description: 'Synthetic relay test',
        createdAt: time,
        updatedAt: time,
      ),
    );
    await tester.pump();

    expect(result.isSent, isFalse);
    expect(result.error, contains('Simulation only'));
    expect(states, isEmpty);
    expect(receipts, isEmpty);
  });

  test('the expiry instant ends relay eligibility', () {
    final expiresAt = DateTime.utc(2026, 12, 2);
    final message = ReceivedEmergencyMessage(
      messageId: 'fixture-sos',
      type: EmergencyType.fire,
      severity: Severity.critical,
      description: 'Synthetic relay test',
      createdAt: expiresAt.subtract(const Duration(hours: 24)),
      expiresAt: expiresAt,
    );

    expect(
      message.isExpiredAt(expiresAt.subtract(const Duration(microseconds: 1))),
      isFalse,
    );
    expect(message.isExpiredAt(expiresAt), isTrue);
  });
}

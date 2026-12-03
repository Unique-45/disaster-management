import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/services/android_relay_discovery.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('radio operations report an OS link separately from peer identity', () async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    addTearDown(() => debugDefaultTargetPlatformOverride = null);
    const channel = MethodChannel('resq/relay_discovery');
    final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    final calls = <String>[];
    messenger.setMockMethodCallHandler(channel, (call) async {
      calls.add(call.method);
      switch (call.method) {
        case 'startBle':
          throw PlatformException(code: 'PERMISSION_DENIED');
        case 'wifiDirectCandidates':
          return [{'address': 'candidate'}];
        case 'wifiDirectConnected':
          return false;
        case 'connectWifiDirect':
          expect(call.arguments, {'address': 'candidate'});
      }
      return null;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
    const discovery = AndroidRelayDiscovery();
    await expectLater(discovery.start(AndroidRelayRadio.bluetoothLe),
      throwsA(isA<PlatformException>().having((e) => e.code, 'code', 'PERMISSION_DENIED')));
    const wifi = AndroidRelayRadio.wifiDirect;
    await discovery.start(wifi);
    final candidates = await discovery.candidates(wifi);
    await discovery.connect(wifi, candidates.single['address']! as String);
    expect(await discovery.linkReady(wifi), isFalse);
    await discovery.stop(wifi);
    expect(calls, ['startBle', 'startWifiDirect', 'wifiDirectCandidates',
      'connectWifiDirect', 'wifiDirectConnected', 'stopWifiDirect']);
  });
  test('radio frame bridges require a complete application response', () async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    addTearDown(() => debugDefaultTargetPlatformOverride = null);
    const channel = MethodChannel('resq/relay_discovery');
    final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    final payload = Uint8List.fromList([19, 21, 22]);
    messenger.setMockMethodCallHandler(channel, (call) async {
      expect(call.arguments, payload);
      if (call.method == 'bleFrame') return Uint8List.fromList([5, 4, 3]);
      if (call.method == 'wifiFrame') throw PlatformException(code: 'TRANSFER_FAILED');
      fail('Unexpected call ${call.method}');
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
    const discovery = AndroidRelayDiscovery();
    expect(await discovery.exchange(AndroidRelayRadio.bluetoothLe, payload), [5, 4, 3]);
    await expectLater(discovery.exchange(AndroidRelayRadio.wifiDirect, payload),
      throwsA(isA<PlatformException>().having((error) => error.code, 'code', 'TRANSFER_FAILED')));
  });
}

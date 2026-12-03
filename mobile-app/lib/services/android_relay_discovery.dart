import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

enum AndroidRelayRadio { bluetoothLe, wifiDirect }

/// Foreground radio interface. A discovered address or link is only a
/// transport candidate. Enrollment and peer authentication are separate.
class AndroidRelayDiscovery {
  const AndroidRelayDiscovery();

  static const _channel = MethodChannel('resq/relay_discovery');

  String _method(AndroidRelayRadio radio, String ble, String wifi) {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) {
      throw UnsupportedError('Android relay discovery is unavailable here.');
    }
    return radio == AndroidRelayRadio.bluetoothLe ? ble : wifi;
  }

  void onFrame(Future<Uint8List> Function(Uint8List)? handler) {
    _channel.setMethodCallHandler(handler == null ? null : (call) async {
      if (call.method != 'receiveFrame' || call.arguments is! Uint8List) {
        throw MissingPluginException('Unknown relay frame method.');
      }
      return handler(call.arguments as Uint8List);
    });
  }

  Future<bool> requestPermissions(AndroidRelayRadio radio) async =>
      await _channel.invokeMethod<bool>('permissions', {
        'radio': radio == AndroidRelayRadio.bluetoothLe ? 'ble' : 'wifi',
      }) ?? false;

  Future<bool> canExchange(AndroidRelayRadio radio) => radio == AndroidRelayRadio.bluetoothLe
      ? linkReady(radio)
      : _channel.invokeMethod<bool>(_method(radio, 'bleConnected', 'wifiCanExchange')).then((value) => value ?? false);

  Future<Uint8List> exchange(AndroidRelayRadio radio, Uint8List frame) async {
    final reply = await _channel.invokeMethod<Uint8List>(_method(radio, 'bleFrame', 'wifiFrame'), frame);
    if (reply == null || reply.isEmpty) throw const FormatException('No complete relay response.');
    return reply;
  }

  Future<void> start(AndroidRelayRadio radio) => _channel.invokeMethod<void>(
    _method(radio, 'startBle', 'startWifiDirect'),
  );

  Future<List<Map<String, Object?>>> candidates(AndroidRelayRadio radio) async {
    final response = await _channel.invokeListMethod<Map>(
      _method(radio, 'bleCandidates', 'wifiDirectCandidates'),
    );
    return (response ?? const [])
        .map((peer) => peer.cast<String, Object?>())
        .toList();
  }

  Future<void> connect(AndroidRelayRadio radio, String address) =>
      _channel.invokeMethod<void>(
        _method(radio, 'connectBle', 'connectWifiDirect'),
        {'address': address},
      );

  Future<bool> linkReady(AndroidRelayRadio radio) async =>
      await _channel.invokeMethod<bool>(
        _method(radio, 'bleConnected', 'wifiDirectConnected'),
      ) ??
      false;

  Future<void> stop(AndroidRelayRadio radio) async {
    if (radio == AndroidRelayRadio.bluetoothLe) {
      await _channel.invokeMethod<void>(
        _method(radio, 'disconnectBle', 'stopWifiDirect'),
      );
    }
    await _channel.invokeMethod<void>(
      _method(radio, 'stopBle', 'stopWifiDirect'),
    );
  }
}

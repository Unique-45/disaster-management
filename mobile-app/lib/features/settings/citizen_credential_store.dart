import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

abstract class CitizenCredentialStore {
  Future<String?> read();
  Future<void> write(String value);
  Future<void> delete();

  static CitizenCredentialStore? platform(String origin) {
    if (kIsWeb ||
        (defaultTargetPlatform != TargetPlatform.android &&
            defaultTargetPlatform != TargetPlatform.iOS)) {
      return null;
    }
    return PlatformCitizenCredentialStore(origin);
  }
}

class PlatformCitizenCredentialStore implements CitizenCredentialStore {
  PlatformCitizenCredentialStore(this.origin);

  final String origin;
  static const _channel = MethodChannel('resq/citizen_credentials');

  @override
  Future<String?> read() => _channel.invokeMethod('read', {'origin': origin});

  @override
  Future<void> write(String value) =>
      _channel.invokeMethod('write', {'origin': origin, 'value': value});

  @override
  Future<void> delete() => _channel.invokeMethod('delete', {'origin': origin});
}

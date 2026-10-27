import 'dart:async';

import '../models/emergency.dart';

enum BluetoothAvailability {
  unsupported,
  permissionNotGranted,
  bluetoothDisabled,
  ready,
}

enum BluetoothConnectionState {
  idle,
  discovering,
  connecting,
  connected,
  sending,
  failed,
}

class NearbyDevice {
  final String deviceId;
  final String name;
  final int rssi;

  const NearbyDevice({
    required this.deviceId,
    required this.name,
    required this.rssi,
  });
}

class ReceivedEmergencyMessage {
  final String messageId;
  final String? incidentId;
  final EmergencyType type;
  final Severity severity;
  final String description;
  final double? latitude;
  final double? longitude;
  final DateTime createdAt;
  final DateTime expiresAt;
  final int hopCount;
  final bool isRelayed;

  const ReceivedEmergencyMessage({
    required this.messageId,
    this.incidentId,
    required this.type,
    required this.severity,
    required this.description,
    this.latitude,
    this.longitude,
    required this.createdAt,
    required this.expiresAt,
    this.hopCount = 0,
    this.isRelayed = false,
  });

  bool get isExpired => DateTime.now().isAfter(expiresAt);
}

class SendMessageResult {
  final bool isSent;
  final String? error;

  const SendMessageResult({required this.isSent, this.error});
}

abstract class BluetoothGateway {
  Stream<List<NearbyDevice>> get nearbyDevices;
  Stream<ReceivedEmergencyMessage> get receivedMessages;
  Stream<BluetoothConnectionState> get stateStream;

  Future<BluetoothAvailability> getAvailability();
  Future<SendMessageResult> sendEmergencyMessage(EmergencyReport report);
  Future<void> startDiscovery();
  Future<void> stopDiscovery();
}

class MockBluetoothGateway implements BluetoothGateway {
  final _deviceController = StreamController<List<NearbyDevice>>.broadcast();
  final _messageController =
      StreamController<ReceivedEmergencyMessage>.broadcast();
  final _stateController =
      StreamController<BluetoothConnectionState>.broadcast();

  BluetoothAvailability _availability = BluetoothAvailability.ready;
  BluetoothConnectionState _state = BluetoothConnectionState.idle;

  void setAvailability(BluetoothAvailability availability) {
    _availability = availability;
  }

  @override
  Stream<List<NearbyDevice>> get nearbyDevices => _deviceController.stream;

  @override
  Stream<ReceivedEmergencyMessage> get receivedMessages =>
      _messageController.stream;

  @override
  Stream<BluetoothConnectionState> get stateStream => _stateController.stream;

  @override
  Future<BluetoothAvailability> getAvailability() async {
    return _availability;
  }

  @override
  Future<void> startDiscovery() async {
    _state = BluetoothConnectionState.discovering;
    _stateController.add(_state);

    // Emit simulated nearby device
    Future.delayed(const Duration(seconds: 1), () {
      _deviceController.add([
        const NearbyDevice(
          deviceId: 'dev_001',
          name: 'Citizen-Peer-A4B1',
          rssi: -65,
        ),
      ]);
    });
  }

  @override
  Future<void> stopDiscovery() async {
    _state = BluetoothConnectionState.idle;
    _stateController.add(_state);
  }

  @override
  Future<SendMessageResult> sendEmergencyMessage(EmergencyReport report) async {
    _state = BluetoothConnectionState.sending;
    _stateController.add(_state);

    await Future.delayed(const Duration(milliseconds: 600));

    _state = BluetoothConnectionState.idle;
    _stateController.add(_state);

    return const SendMessageResult(isSent: true);
  }

  void simulateIncomingMessage(ReceivedEmergencyMessage msg) {
    _messageController.add(msg);
  }

  void dispose() {
    _deviceController.close();
    _messageController.close();
    _stateController.close();
  }
}

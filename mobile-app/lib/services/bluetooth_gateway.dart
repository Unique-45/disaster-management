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

  bool get isExpired => isExpiredAt(DateTime.now());

  bool isExpiredAt(DateTime time) => !time.isBefore(expiresAt);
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

/// Exercise fixture. This gateway never establishes a peer link or sends data.
class MockBluetoothGateway implements BluetoothGateway {
  final _deviceController = StreamController<List<NearbyDevice>>.broadcast();
  final _messageController =
      StreamController<ReceivedEmergencyMessage>.broadcast();
  final _stateController =
      StreamController<BluetoothConnectionState>.broadcast();

  BluetoothAvailability _availability = BluetoothAvailability.ready;
  BluetoothConnectionState _state = BluetoothConnectionState.idle;
  Timer? _discoveryTimer;
  bool _disposed = false;

  void setAvailability(BluetoothAvailability availability) {
    if (_disposed) return;
    _availability = availability;
    if (availability != BluetoothAvailability.ready) _stopDiscovery();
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
    return _disposed ? BluetoothAvailability.unsupported : _availability;
  }

  @override
  Future<void> startDiscovery() async {
    if (_disposed ||
        _availability != BluetoothAvailability.ready ||
        _state == BluetoothConnectionState.discovering) {
      return;
    }
    _state = BluetoothConnectionState.discovering;
    _stateController.add(_state);

    _discoveryTimer = Timer(const Duration(seconds: 1), () {
      _discoveryTimer = null;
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
    _stopDiscovery();
  }

  void _stopDiscovery() {
    if (_disposed || _state != BluetoothConnectionState.discovering) return;
    _discoveryTimer?.cancel();
    _discoveryTimer = null;
    _state = BluetoothConnectionState.idle;
    _stateController.add(_state);
    _deviceController.add(const []);
  }

  @override
  Future<SendMessageResult> sendEmergencyMessage(EmergencyReport report) async {
    return const SendMessageResult(
      isSent: false,
      error: 'Simulation only. No Bluetooth message was sent.',
    );
  }

  void simulateIncomingMessage(ReceivedEmergencyMessage msg) {
    if (_disposed ||
        _availability != BluetoothAvailability.ready ||
        msg.isExpired) {
      return;
    }
    _messageController.add(msg);
  }

  void dispose() {
    if (_disposed) return;
    _disposed = true;
    _discoveryTimer?.cancel();
    _deviceController.close();
    _messageController.close();
    _stateController.close();
  }
}

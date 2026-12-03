import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../settings/citizen_session.dart';

class AndroidPush extends WidgetsBindingObserver {
  AndroidPush(this.session, this.navigator) {
    WidgetsBinding.instance.addObserver(this);
    session.addListener(_schedule);
    _timer = Timer.periodic(const Duration(seconds: 20), (_) => _schedule());
  }

  static bool get enabled =>
      const bool.fromEnvironment('RESQ_ANDROID_FCM') &&
      !kIsWeb &&
      defaultTargetPlatform == TargetPlatform.android;

  static const _channel = MethodChannel('resq/android_push');
  static const _devices = '/api/v1/notifications/devices';
  final CitizenSession session;
  final GlobalKey<NavigatorState> navigator;
  late final Timer _timer;
  bool _configured = false;
  bool _running = false;
  bool _disposed = false;
  bool _signingOut = false;
  String? _sessionId;
  String? _binding;
  String? _token;

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _schedule();
  }

  void _schedule() {
    if (_disposed ||
        _running ||
        session.restoring ||
        session.busy ||
        WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) {
      return;
    }
    unawaited(_synchronize());
  }

  Future<void> _synchronize() async {
    _running = true;
    final reference = session.sessionId;
    bool current() =>
        !_disposed && !_signingOut && session.sessionId == reference;
    try {
      if (reference == null) {
        await _channel.invokeMethod<void>('binding');
        _sessionId = _binding = _token = null;
        return;
      }
      _signingOut = false;
      if (session.offlineOnly) return;
      if (!_configured) {
        _configured = await _channel.invokeMethod<bool>('configure') == true;
        if (!_configured || !current()) return;
      }
      if (_sessionId != reference) {
        if (_sessionId != null) await _channel.invokeMethod<void>('binding');
        _sessionId = reference;
        _token = _binding = null;
      }
      final allowed = await _channel.invokeMethod<bool>('allowed') == true;
      if (!current()) return;
      if (!allowed) {
        final binding =
            _binding ?? await _channel.invokeMethod<String>('currentBinding');
        await _channel.invokeMethod<void>('binding');
        _token = null;
        _binding = binding;
        if (binding != null && current()) {
          final response = await session.api.postWithMetadata(
            '$_devices/$binding/revoke',
          );
          if (response.statusCode == 204 || response.statusCode == 404) {
            _binding = null;
          }
        }
        return;
      }
      if (navigator.currentState != null) {
        final tap = await _channel.invokeMapMethod<String, String>('tapped');
        if (tap != null && current()) {
          unawaited(navigator.currentState?.pushNamed(
            '/nearby_inbox', arguments: tap['noticeId'],
          ));
        }
      }
      final token = await _channel
          .invokeMethod<String>('token')
          .timeout(const Duration(seconds: 8));
      if (token == null || !current()) return;
      if (token != _token || _binding == null) {
        final device = await _channel.invokeMethod<String>('device');
        if (device == null || !current()) return;
        final response = await session.api.post(
          _devices,
          body: {
            'platform': 'ANDROID',
            'deviceId': device,
            'token': token,
            'permission': true,
          },
        );
        final binding = (response['data'] as Map?)?['id'];
        if (response['success'] != true || binding is! String || !current()) {
          return;
        }
        await _channel.invokeMethod<void>('binding', {'id': binding});
        if (!current()) {
          await _channel.invokeMethod<void>('binding');
          return;
        }
        _binding = binding;
        _token = token;
      }
      final receipts =
          await _channel.invokeListMethod<String>('receipts') ??
          const <String>[];
      for (final receipt in receipts.take(20)) {
        if (!current()) break;
        final [binding, notice, attempt, expiry] = receipt.split('/');
        final expires = int.parse(expiry) * 1000;
        final expired = expires <= DateTime.now().millisecondsSinceEpoch;
        if (expired || binding != _binding) {
          await _channel.invokeMethod<void>('removeReceipt', {
            'value': receipt,
          });
          continue;
        }
        final result = await session.api.postWithMetadata(
          '$_devices/$binding/receipts/$notice',
          body: {'attemptId': attempt},
        );
        final data = result.body?['data'];
        if (result.statusCode == 404 || (result.statusCode == 200 &&
            data is Map &&
            data['state'] == 'DEVICE_REPORTED' &&
            data['synthetic'] == false)) {
          await _channel.invokeMethod<void>('removeReceipt', {
            'value': receipt,
          });
        }
      }
    } on Exception {
      // The authenticated inbox and emergency submission remain available independently.
      // A later foreground poll retries registration or pending receipts.
    } finally {
      _running = false;
    }
  }

  Future<void> signOut() async {
    _signingOut = true;
    _binding = _token = null;
    try {
      await _channel
          .invokeMethod<void>('logout')
          .timeout(const Duration(seconds: 2));
    } on Exception {
      // Local binding is cleared first. Backend session revocation follows independently.
    }
  }

  void dispose() {
    _disposed = true;
    _timer.cancel();
    session.removeListener(_schedule);
    WidgetsBinding.instance.removeObserver(this);
  }
}

import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:provider/provider.dart';

import '../../data/remote/api_client.dart';
import '../../models/location_snapshot.dart';
import '../../services/location_service.dart';

class NearbyPresence extends StatefulWidget {
  const NearbyPresence({super.key, required this.child});

  final Widget child;

  @override
  State<NearbyPresence> createState() => _NearbyPresenceState();
}

class _NearbyPresenceState extends State<NearbyPresence> {
  Timer? _timer;
  bool _sending = false;
  bool _shared = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(_check());
    });
    _timer = Timer.periodic(const Duration(seconds: 45), (_) => _check());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _check() async {
    if (_sending ||
        !mounted ||
        WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) {
      return;
    }
    final location = context.read<LocationService>();
    final api = context.read<ApiClient>();
    if (api.authToken == null) return;
    _sending = true;
    try {
      final allowed =
          await location.checkPermission() == LocationPermissionStatus.granted;
      if (!mounted) return;
      final fix = allowed
          ? await location.getCurrentLocation(
              timeout: const Duration(seconds: 6),
            )
          : null;
      if (!mounted || WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) return;
      final accuracy = fix?.accuracyMeters;
      if (fix != null &&
          fix.isCurrent &&
          fix.source == LocationSource.gps &&
          accuracy != null &&
          accuracy.isFinite &&
          accuracy >= 0 &&
          accuracy <= 100) {
        await api.post(
          '/api/v1/nearby/position',
          body: {
            'latitude': fix.latitude,
            'longitude': fix.longitude,
            'accuracyMeters': accuracy,
            'capturedAt': fix.capturedAt.toUtc().toIso8601String(),
          },
        );
        _shared = true;
      } else if (_shared) {
        await api.post('/api/v1/nearby/position/clear');
        _shared = false;
      }
    } catch (_) {
      // The position lease expires if the service or location is unavailable.
    } finally {
      _sending = false;
    }
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

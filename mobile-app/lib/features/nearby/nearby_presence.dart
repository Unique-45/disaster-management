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
  StreamSubscription<LocationSnapshot>? _subscription;
  DateTime? _lastSentAt;
  bool _sending = false;
  bool _shared = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        unawaited(_check());
        unawaited(_startStream());
      }
    });
    _timer = Timer.periodic(const Duration(seconds: 45), (_) => _check());
  }

  @override
  void dispose() {
    _timer?.cancel();
    unawaited(_subscription?.cancel());
    super.dispose();
  }

  Future<void> _startStream() async {
    if (!mounted) return;
    final location = context.read<LocationService>();
    final allowed =
        await location.checkPermission() == LocationPermissionStatus.granted;
    if (!mounted || !allowed) return;
    _subscription = location.positionStream(distanceFilterMeters: 30).listen(
      (fix) {
        final now = DateTime.now();
        if (_lastSentAt != null &&
            now.difference(_lastSentAt!) < const Duration(seconds: 15)) {
          return;
        }
        unawaited(_publishFix(fix));
      },
      onError: (_) {},
    );
  }

  Future<void> _publishFix(LocationSnapshot? fix) async {
    if (_sending ||
        !mounted ||
        WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) {
      return;
    }
    final api = context.read<ApiClient>();
    _sending = true;
    try {
      final accuracy = fix?.accuracyMeters;
      if (fix != null &&
          fix.isCurrent &&
          fix.source == LocationSource.gps &&
          LocationService.isValidCoordinate(fix.latitude, fix.longitude) &&
          accuracy != null &&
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
        _lastSentAt = DateTime.now();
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

  Future<void> _check() async {
    if (_sending ||
        !mounted ||
        WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) {
      return;
    }
    final location = context.read<LocationService>();
    try {
      final allowed =
          await location.checkPermission() == LocationPermissionStatus.granted;
      if (!mounted) return;
      final fix = allowed
          ? await location.getCurrentLocation(
              timeout: const Duration(seconds: 6),
            )
          : null;
      await _publishFix(fix);
    } catch (_) {
      // Ignored cleanly; timer retries on next foreground interval.
    }
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

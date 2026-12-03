import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../models/location_snapshot.dart';

class ReportPinPicker extends StatefulWidget {
  const ReportPinPicker({super.key, required this.tiles, this.initial});

  final Uri tiles;
  final LocationSnapshot? initial;

  static Uri? get configuredTiles {
    const configured = String.fromEnvironment('RESQ_REPORT_MAP_TILE_ORIGIN');
    final uri = Uri.tryParse(configured);
    if (uri == null ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty ||
        uri.hasQuery ||
        uri.hasFragment) {
      return null;
    }
    if (uri.scheme == 'https') return uri;
    const demo = bool.fromEnvironment('RESQ_LOCAL_DEMO');
    if (demo &&
        uri.scheme == 'http' &&
        ['127.0.0.1', 'localhost'].contains(uri.host)) {
      return uri;
    }
    return null;
  }

  @override
  State<ReportPinPicker> createState() => _ReportPinPickerState();
}

class _ReportPinPickerState extends State<ReportPinPicker> {
  static const _tileSize = 256.0;
  late int _zoom = widget.initial == null ? 1 : 13;
  late Offset _center = _project(
    widget.initial?.latitude ?? 0,
    widget.initial?.longitude ?? 0,
    _zoom,
  );
  ({double latitude, double longitude})? _pin;

  double get _worldSize => _tileSize * (1 << _zoom);

  static Offset _project(double latitude, double longitude, int zoom) {
    final size = _tileSize * (1 << zoom);
    final sinLat = math.sin(latitude.clamp(-85.0511, 85.0511) * math.pi / 180);
    return Offset(
      (longitude + 180) / 360 * size,
      (0.5 - math.log((1 + sinLat) / (1 - sinLat)) / (4 * math.pi)) * size,
    );
  }

  ({double latitude, double longitude}) _coordinate(Offset world) {
    final n = math.pi * (1 - 2 * world.dy.clamp(0, _worldSize) / _worldSize);
    return (
      latitude: math.atan((math.exp(n) - math.exp(-n)) / 2) * 180 / math.pi,
      longitude: (world.dx % _worldSize) / _worldSize * 360 - 180,
    );
  }

  void _pan(Offset delta) {
    final next = _center - delta;
    setState(
      () =>
          _center = Offset(next.dx % _worldSize, next.dy.clamp(0, _worldSize)),
    );
  }

  void _changeZoom(int next) {
    if (next < 1 || next > 18) return;
    setState(() {
      _center *= math.pow(2, next - _zoom).toDouble();
      _zoom = next;
    });
  }

  Uri _tile(int x, int y) => widget.tiles.replace(
    pathSegments: [
      ...widget.tiles.pathSegments.where((part) => part.isNotEmpty),
      '$_zoom',
      '$x',
      '$y.png',
    ],
  );

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      scrollable: true,
      title: const Text('Choose incident location'),
      content: SizedBox(
        width: 480,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Drag to move, use + or − to zoom, and tap to place a pin.',
            ),
            const SizedBox(height: 8),
            SizedBox(
              height: 240,
              child: LayoutBuilder(
                builder: (context, constraints) {
                  final half = Offset(
                    constraints.maxWidth / 2,
                    constraints.maxHeight / 2,
                  );
                  final origin = _center - half;
                  final tiles = 1 << _zoom;
                  final firstX = (origin.dx / _tileSize).floor();
                  final firstY = math.max(0, (origin.dy / _tileSize).floor());
                  final lastX = ((origin.dx + constraints.maxWidth) / _tileSize)
                      .floor();
                  final lastY = math.min(
                    tiles - 1,
                    ((origin.dy + constraints.maxHeight) / _tileSize).floor(),
                  );
                  final pin = _pin;
                  Offset? marker;
                  if (pin != null) {
                    final projected = _project(
                      pin.latitude,
                      pin.longitude,
                      _zoom,
                    );
                    final distance =
                        (projected.dx - _center.dx + _worldSize / 2) %
                            _worldSize -
                        _worldSize / 2;
                    marker = Offset(
                      half.dx + distance,
                      projected.dy - origin.dy,
                    );
                  }
                  return GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onPanUpdate: (details) => _pan(details.delta),
                    child: ClipRect(
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          const ColoredBox(color: Color(0xFFE2E8F0)),
                          for (var y = firstY; y <= lastY; y++)
                            for (var x = firstX; x <= lastX; x++)
                              Positioned(
                                left: x * _tileSize - origin.dx,
                                top: y * _tileSize - origin.dy,
                                width: _tileSize,
                                height: _tileSize,
                                child: Image.network(
                                  _tile(x % tiles, y).toString(),
                                  fit: BoxFit.fill,
                                  webHtmlElementStrategy:
                                      WebHtmlElementStrategy.fallback,
                                  frameBuilder:
                                      (context, child, frame, loaded) {
                                        if (frame == null && !loaded) {
                                          return child;
                                        }
                                        return GestureDetector(
                                          behavior: HitTestBehavior.opaque,
                                          onTapUp: (details) => setState(
                                            () => _pin = _coordinate(
                                              Offset(
                                                    x * _tileSize,
                                                    y * _tileSize,
                                                  ) +
                                                  details.localPosition,
                                            ),
                                          ),
                                          child: child,
                                        );
                                      },
                                  errorBuilder: (_, _, _) => const ColoredBox(
                                    color: Color(0xFFF1F5F9),
                                    child: Center(
                                      child: Text('Map tile unavailable'),
                                    ),
                                  ),
                                ),
                              ),
                          if (marker != null)
                            Positioned(
                              left: marker.dx - 14,
                              top: marker.dy - 28,
                              child: const Icon(
                                Icons.location_pin,
                                color: Color(0xFFB91C1C),
                                size: 28,
                              ),
                            ),
                          Positioned(
                            right: 4,
                            top: 4,
                            child: Material(
                              child: Column(
                                children: [
                                  IconButton(
                                    tooltip: 'Zoom in',
                                    onPressed: _zoom < 18
                                        ? () => _changeZoom(_zoom + 1)
                                        : null,
                                    icon: const Icon(Icons.add),
                                  ),
                                  IconButton(
                                    tooltip: 'Zoom out',
                                    onPressed: _zoom > 1
                                        ? () => _changeZoom(_zoom - 1)
                                        : null,
                                    icon: const Icon(Icons.remove),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
            const Text('© OpenStreetMap contributors · map data'),
            if (_pin case final pin?)
              Text(
                '${pin.latitude.toStringAsFixed(5)}, ${pin.longitude.toStringAsFixed(5)}',
              ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: _pin == null ? null : () => Navigator.pop(context, _pin),
          child: const Text('Use this pin'),
        ),
      ],
    );
  }
}

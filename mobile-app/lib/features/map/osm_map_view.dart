import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';
import '../../models/emergency.dart';
import '../../models/location_snapshot.dart';
import '../../models/route_result.dart';

class OsmMapView extends StatefulWidget {
  final LocationSnapshot? userLocation;
  final bool hasCurrentGps;
  final List<EmergencyReport> incidents;
  final RouteResult? route;
  final ValueChanged<EmergencyReport> onIncidentTap;

  const OsmMapView({
    super.key,
    required this.userLocation,
    required this.hasCurrentGps,
    required this.incidents,
    required this.route,
    required this.onIncidentTap,
  });

  @override
  State<OsmMapView> createState() => _OsmMapViewState();
}

class _OsmMapViewState extends State<OsmMapView> {
  static const double _tileSize = 256.0;
  static const int _minZoom = 3;
  static const int _maxZoom = 18;

  late double _centerLat;
  late double _centerLng;
  int _zoom = 13;

  @override
  void initState() {
    super.initState();
    _syncInitialCenter();
  }

  @override
  void didUpdateWidget(covariant OsmMapView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userLocation?.latitude != widget.userLocation?.latitude ||
        oldWidget.userLocation?.longitude != widget.userLocation?.longitude) {
      if (widget.userLocation != null) {
        _centerLat = widget.userLocation!.latitude;
        _centerLng = widget.userLocation!.longitude;
      }
    }
  }

  void _syncInitialCenter() {
    if (widget.userLocation != null) {
      _centerLat = widget.userLocation!.latitude;
      _centerLng = widget.userLocation!.longitude;
      return;
    }
    for (final incident in widget.incidents) {
      if (incident.location != null) {
        _centerLat = incident.location!.latitude;
        _centerLng = incident.location!.longitude;
        return;
      }
    }
    _centerLat = 28.6139;
    _centerLng = 77.2090;
  }

  void _recenter() {
    setState(() {
      _syncInitialCenter();
      _zoom = 14;
    });
  }

  void _zoomBy(int delta) {
    setState(() {
      _zoom = (_zoom + delta).clamp(_minZoom, _maxZoom);
    });
  }

  static Offset _latLngToWorld(double lat, double lng, int zoom) {
    final scale = _tileSize * math.pow(2, zoom);
    final clampedLat = lat.clamp(-85.05112878, 85.05112878);
    final x = (lng + 180.0) / 360.0 * scale;
    final sinLat = math.sin(clampedLat * math.pi / 180.0);
    final y =
        (0.5 - math.log((1 + sinLat) / (1 - sinLat)) / (4 * math.pi)) * scale;
    return Offset(x, y);
  }

  static (double, double) _worldToLatLng(Offset world, int zoom) {
    final scale = _tileSize * math.pow(2, zoom);
    final lng = world.dx / scale * 360.0 - 180.0;
    final n = math.pi - 2.0 * math.pi * world.dy / scale;
    final lat = 180.0 / math.pi * math.atan(0.5 * (math.exp(n) - math.exp(-n)));
    return (lat.clamp(-85.05112878, 85.05112878), ((lng + 540) % 360) - 180);
  }

  Color _hazardColor(EmergencyReport incident) {
    if (incident.location == null) return Colors.grey;
    return switch (incident.severity) {
      Severity.critical => Colors.red.shade700,
      Severity.high || Severity.moderate || Severity.low => Colors.orange.shade700,
      Severity.unknown => Colors.grey.shade600,
    };
  }

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Container(
        height: 340,
        decoration: BoxDecoration(
          color: const Color(0xFFE8EEF5),
          border: Border.all(color: AppColors.border),
          borderRadius: BorderRadius.circular(12),
        ),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final width = constraints.maxWidth;
            final height = constraints.maxHeight;
            final centerWorld = _latLngToWorld(_centerLat, _centerLng, _zoom);
            final topLeftWorld = Offset(
              centerWorld.dx - width / 2,
              centerWorld.dy - height / 2,
            );
            final maxTile = (1 << _zoom);
            final startTileX = (topLeftWorld.dx / _tileSize).floor();
            final endTileX = ((topLeftWorld.dx + width) / _tileSize).floor();
            final startTileY = (topLeftWorld.dy / _tileSize).floor();
            final endTileY = ((topLeftWorld.dy + height) / _tileSize).floor();

            final tiles = <Widget>[];
            for (var tx = startTileX; tx <= endTileX; tx++) {
              for (var ty = startTileY; ty <= endTileY; ty++) {
                if (ty < 0 || ty >= maxTile) continue;
                final wrappedX = ((tx % maxTile) + maxTile) % maxTile;
                final left = tx * _tileSize - topLeftWorld.dx;
                final top = ty * _tileSize - topLeftWorld.dy;
                tiles.add(
                  Positioned(
                    left: left,
                    top: top,
                    width: _tileSize,
                    height: _tileSize,
                    child: Image.network(
                      'https://tile.openstreetmap.org/$_zoom/$wrappedX/$ty.png',
                      headers: const {'User-Agent': 'ResQSafe360/1.0'},
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => Container(
                        decoration: BoxDecoration(
                          color: const Color(0xFFE8EEF5),
                          border: Border.all(
                            color: Colors.black.withValues(alpha: 0.04),
                          ),
                        ),
                      ),
                    ),
                  ),
                );
              }
            }

            final routeScreenPoints = (widget.route?.geometry ?? const <RoutePoint>[])
                .map((p) {
                  final w = _latLngToWorld(p.latitude, p.longitude, _zoom);
                  return Offset(w.dx - topLeftWorld.dx, w.dy - topLeftWorld.dy);
                })
                .toList(growable: false);

            final markers = <Widget>[];
            if (widget.userLocation != null) {
              final userWorld = _latLngToWorld(
                widget.userLocation!.latitude,
                widget.userLocation!.longitude,
                _zoom,
              );
              final ux = userWorld.dx - topLeftWorld.dx;
              final uy = userWorld.dy - topLeftWorld.dy;
              final userColor = widget.hasCurrentGps
                  ? const Color(0xFF1565C0)
                  : Colors.grey.shade600;
              markers.add(
                Positioned(
                  left: ux - 14,
                  top: uy - 14,
                  child: Tooltip(
                    message: widget.hasCurrentGps
                        ? 'Your current GPS location'
                        : 'Last-known / selected location',
                    child: Container(
                      width: 28,
                      height: 28,
                      decoration: BoxDecoration(
                        color: userColor,
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white, width: 3),
                        boxShadow: const [
                          BoxShadow(color: Colors.black26, blurRadius: 4),
                        ],
                      ),
                      child: const Icon(
                        Icons.person_pin_circle,
                        color: Colors.white,
                        size: 16,
                      ),
                    ),
                  ),
                ),
              );
            }

            for (final incident in widget.incidents) {
              final loc = incident.location;
              if (loc == null) continue;
              final w = _latLngToWorld(loc.latitude, loc.longitude, _zoom);
              final sx = w.dx - topLeftWorld.dx;
              final sy = w.dy - topLeftWorld.dy;
              final color = _hazardColor(incident);
              markers.add(
                Positioned(
                  left: sx - 18,
                  top: sy - 34,
                  child: GestureDetector(
                    onTap: () => widget.onIncidentTap(incident),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          padding: const EdgeInsets.all(5),
                          decoration: BoxDecoration(
                            color: color,
                            shape: BoxShape.circle,
                            border: Border.all(color: Colors.white, width: 2),
                            boxShadow: const [
                              BoxShadow(color: Colors.black26, blurRadius: 4),
                            ],
                          ),
                          child: const Icon(
                            Icons.warning_amber_rounded,
                            color: Colors.white,
                            size: 16,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }

            return GestureDetector(
              onPanUpdate: (details) {
                final newWorld = Offset(
                  centerWorld.dx - details.delta.dx,
                  centerWorld.dy - details.delta.dy,
                );
                final (lat, lng) = _worldToLatLng(newWorld, _zoom);
                setState(() {
                  _centerLat = lat;
                  _centerLng = lng;
                });
              },
              child: Stack(
                children: [
                  ...tiles,
                  if (routeScreenPoints.length >= 2)
                    Positioned.fill(
                      child: IgnorePointer(
                        child: CustomPaint(
                          painter: _RoutePainter(routeScreenPoints),
                        ),
                      ),
                    ),
                  ...markers,
                  // Zoom & recenter controls
                  Positioned(
                    right: 10,
                    top: 10,
                    child: Column(
                      children: [
                        _MapControlButton(
                          icon: Icons.add,
                          tooltip: 'Zoom in',
                          onPressed: _zoom >= _maxZoom ? null : () => _zoomBy(1),
                        ),
                        const SizedBox(height: 6),
                        _MapControlButton(
                          icon: Icons.remove,
                          tooltip: 'Zoom out',
                          onPressed: _zoom <= _minZoom ? null : () => _zoomBy(-1),
                        ),
                        const SizedBox(height: 6),
                        _MapControlButton(
                          icon: Icons.my_location,
                          tooltip: 'Center map',
                          onPressed: _recenter,
                        ),
                      ],
                    ),
                  ),
                  // OSM attribution
                  Positioned(
                    left: 8,
                    top: 8,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.9),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        '© OpenStreetMap · z$_zoom',
                        style: const TextStyle(
                          fontSize: 10,
                          color: AppColors.textSecondary,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}

class _MapControlButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;

  const _MapControlButton({
    required this.icon,
    required this.tooltip,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white.withValues(alpha: 0.92),
      elevation: 2,
      borderRadius: BorderRadius.circular(8),
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onPressed,
        child: SizedBox(
          width: 34,
          height: 34,
          child: Tooltip(
            message: tooltip,
            child: Icon(
              icon,
              size: 18,
              color: onPressed == null ? Colors.grey : AppColors.textPrimary,
            ),
          ),
        ),
      ),
    );
  }
}

class _RoutePainter extends CustomPainter {
  final List<Offset> points;
  const _RoutePainter(this.points);

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()..moveTo(points.first.dx, points.first.dy);
    for (var i = 1; i < points.length; i++) {
      path.lineTo(points[i].dx, points[i].dy);
    }
    final borderPaint = Paint()
      ..color = Colors.white
      ..strokeWidth = 7
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final linePaint = Paint()
      ..color = const Color(0xFF1565C0)
      ..strokeWidth = 4
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(path, borderPaint);
    canvas.drawPath(path, linePaint);
  }

  @override
  bool shouldRepaint(covariant _RoutePainter oldDelegate) =>
      oldDelegate.points != points;
}

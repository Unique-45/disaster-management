import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../../core/widgets/area_lookup.dart';

typedef _Place = ({double latitude, double longitude, String name});

class NearbyPlaceNames {
  static Future<List<_Place>>? _catalogue;

  static Future<String?> find(AreaPoint point) async {
    try {
      final places = await (_catalogue ??= _load());
      return _closest(places, point);
    } catch (_) {
      _catalogue = null;
      return null;
    }
  }

  static Future<List<_Place>> _load() async => compute(
    _parse,
    await rootBundle.loadString('assets/places/geonames.tsv'),
  );

  static List<_Place> _parse(String data) => [
    for (final row in const LineSplitter().convert(data))
      if (row.isNotEmpty && !row.startsWith('#')) _place(row.split('\t')),
  ];

  static _Place _place(List<String> fields) => (
    latitude: double.parse(fields[0]),
    longitude: double.parse(fields[1]),
    name: fields[2],
  );

  static String? _closest(List<_Place> places, AreaPoint point) {
    const earthRadiusKm = 6371.0;
    const maxDistanceKm = 25.0;
    const radians = math.pi / 180;
    const latitudeWindow = maxDistanceKm / earthRadiusKm / radians;
    final minimumLatitude = point.latitude - latitudeWindow;
    final maximumLatitude = point.latitude + latitudeWindow;

    // The catalogue is sorted by latitude. Only scan places within reach.
    var start = 0;
    var end = places.length;
    while (start < end) {
      final middle = (start + end) ~/ 2;
      if (places[middle].latitude < minimumLatitude) {
        start = middle + 1;
      } else {
        end = middle;
      }
    }

    final latitudeCos = math.cos(point.latitude * radians);
    final limit = math.sin(maxDistanceKm / (2 * earthRadiusKm));
    var nearest = limit * limit;
    String? name;
    for (var index = start; index < places.length; index++) {
      final place = places[index];
      if (place.latitude > maximumLatitude) break;
      final deltaLatitude = math.sin(
        (place.latitude - point.latitude) * radians / 2,
      );
      final deltaLongitude = math.sin(
        (place.longitude - point.longitude) * radians / 2,
      );
      final distance =
          deltaLatitude * deltaLatitude +
          latitudeCos *
              math.cos(place.latitude * radians) *
              deltaLongitude *
              deltaLongitude;
      if (distance < nearest) {
        nearest = distance;
        name = place.name;
      }
    }
    return name;
  }
}

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/features/weather/nearby_place_names.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test(
    'bundled place names resolve real locations without a geocoding API',
    () async {
      expect(
        await NearbyPlaceNames.find((latitude: 19.08, longitude: 72.88)),
        'Mumbai',
      );
      expect(
        await NearbyPlaceNames.find((latitude: 28.61, longitude: 77.21)),
        'New Delhi',
      );
      expect(
        await NearbyPlaceNames.find((latitude: 12.97, longitude: 77.59)),
        'Bengaluru',
      );
      expect(await NearbyPlaceNames.find((latitude: 0, longitude: 0)), isNull);
    },
  );
}

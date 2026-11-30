import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/data/repositories/route_repository.dart';
import 'package:mobile_app/features/map/map_controller.dart';
import 'package:mobile_app/features/map/map_screen.dart';
import 'package:mobile_app/mock/mock_emergency_repository.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/models/route_result.dart';
import 'package:mobile_app/models/sync_state.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:provider/provider.dart';

class CapturingRouteRepository implements RouteRepository {
  double? lastOriginLat;
  double? lastOriginLng;
  double? lastDestLat;
  double? lastDestLng;
  int callCount = 0;

  @override
  Future<RouteResult> getRoute({
    required double originLat,
    required double originLng,
    required double destLat,
    required double destLng,
    bool avoidUnverifiedHazards = true,
  }) async {
    lastOriginLat = originLat;
    lastOriginLng = originLng;
    lastDestLat = destLat;
    lastDestLng = destLng;
    callCount++;

    return RouteResult(
      requestId: 'test_route_$callCount',
      status: RouteStatus.routeFound,
      algorithm: 'DYNAMIC_A_STAR',
      generatedAt: DateTime.now(),
      dataFreshness: FreshnessState.current,
      warnings: ['Active hazard zone avoided.'],
      distanceMeters: 1200,
      estimatedDurationSeconds: 900,
      geometry: [
        RoutePoint(originLat, originLng),
        RoutePoint(destLat, destLng),
      ],
      blockedEdgesExcluded: true,
    );
  }
}

void main() {
  group('Map Location & GPS Synchronization Tests', () {
    late MockEmergencyRepository mockEmergencyRepo;
    late CapturingRouteRepository capturingRouteRepo;
    late MockLocationService mockLocationService;

    setUp(() {
      mockEmergencyRepo = MockEmergencyRepository(isSimulatedOnline: true);
      capturingRouteRepo = CapturingRouteRepository();
      mockLocationService = MockLocationService();
    });

    test('1. Fetches and displays actual device GPS coordinates when permission is granted', () async {
      // Simulate real device coordinates from Bangalore (completely distinct from default 28.614, 77.209)
      const realLat = 12.9716;
      const realLng = 77.5946;
      final realDeviceFix = LocationSnapshot(
        latitude: realLat,
        longitude: realLng,
        accuracyMeters: 8.5,
        capturedAt: DateTime.now(),
        source: LocationSource.gps,
        isCurrent: true,
      );

      mockLocationService.setPermissionStatus(LocationPermissionStatus.granted);
      mockLocationService.setServiceEnabled(true);
      mockLocationService.setMockLocation(realDeviceFix);

      final controller = MapController(
        emergencyRepository: mockEmergencyRepo,
        routeRepository: capturingRouteRepo,
        locationService: mockLocationService,
      );

      await controller.loadMapData();

      // Verify user location uses device GPS
      expect(controller.userLocation, isNotNull);
      expect(controller.userLocation!.latitude, equals(realLat));
      expect(controller.userLocation!.longitude, equals(realLng));
      expect(controller.userLocation!.isCurrent, isTrue);
      expect(controller.userLocation!.source, equals(LocationSource.gps));
      expect(controller.hasCurrentGpsLocation, isTrue);
      expect(controller.hasLastKnownLocation, isFalse);
      expect(controller.isLocationUnavailable, isFalse);

      // Verify route calculation passed the ACTUAL device coordinates as origin
      expect(capturingRouteRepo.callCount, greaterThan(0));
      expect(capturingRouteRepo.lastOriginLat, equals(realLat));
      expect(capturingRouteRepo.lastOriginLng, equals(realLng));
    });

    test('2. Permission denied does not invent coordinates and handles fallback honestly', () async {
      mockLocationService.setPermissionStatus(LocationPermissionStatus.denied);
      mockLocationService.setServiceEnabled(true);
      mockLocationService.setMockLocation(null);
      mockLocationService.setLastKnownLocation(null);

      final controller = MapController(
        emergencyRepository: mockEmergencyRepo,
        routeRepository: capturingRouteRepo,
        locationService: mockLocationService,
      );

      await controller.loadMapData(requestPermissionIfNeeded: false);

      expect(controller.permissionStatus, equals(LocationPermissionStatus.denied));
      expect(controller.userLocation, isNull);
      expect(controller.hasCurrentGpsLocation, isFalse);
      expect(controller.isLocationUnavailable, isTrue);
      expect(controller.currentRoute, isNull); // Does not calculate fake route without coordinates
      expect(controller.locationStatusMessage, contains('Location permission denied'));

      // If last known location exists, verify it is labeled as last-known, NEVER as current GPS
      final staleFix = LocationSnapshot(
        latitude: 19.0760,
        longitude: 72.8777,
        accuracyMeters: 25.0,
        capturedAt: DateTime.now().subtract(const Duration(hours: 3)),
        source: LocationSource.lastKnown,
        isCurrent: false,
      );
      mockLocationService.setLastKnownLocation(staleFix);

      await controller.loadMapData(requestPermissionIfNeeded: false);

      expect(controller.userLocation, isNotNull);
      expect(controller.userLocation!.latitude, equals(19.0760));
      expect(controller.userLocation!.isCurrent, isFalse);
      expect(controller.hasCurrentGpsLocation, isFalse);
      expect(controller.hasLastKnownLocation, isTrue);
    });

    test('3. Handles Location Services Disabled (GPS off)', () async {
      mockLocationService.setServiceEnabled(false);
      mockLocationService.setLastKnownLocation(null);

      final controller = MapController(
        emergencyRepository: mockEmergencyRepo,
        routeRepository: capturingRouteRepo,
        locationService: mockLocationService,
      );

      await controller.loadMapData();

      expect(controller.permissionStatus, equals(LocationPermissionStatus.servicesDisabled));
      expect(controller.userLocation, isNull);
      expect(controller.isLocationUnavailable, isTrue);
      expect(controller.locationStatusMessage, contains('Location services are disabled'));
    });

    test('4. Handles Permanently Denied Permission', () async {
      mockLocationService.setPermissionStatus(LocationPermissionStatus.permanentlyDenied);
      mockLocationService.setServiceEnabled(true);
      mockLocationService.setLastKnownLocation(null);

      final controller = MapController(
        emergencyRepository: mockEmergencyRepo,
        routeRepository: capturingRouteRepo,
        locationService: mockLocationService,
      );

      await controller.loadMapData(requestPermissionIfNeeded: false);

      expect(controller.permissionStatus, equals(LocationPermissionStatus.permanentlyDenied));
      expect(controller.locationStatusMessage, contains('permanently denied'));
    });

    test('5. Handles GPS Timeout gracefully without crash or fabricated location', () async {
      mockLocationService.setPermissionStatus(LocationPermissionStatus.granted);
      mockLocationService.setServiceEnabled(true);
      mockLocationService.setSimulateTimeout(true);
      mockLocationService.setLastKnownLocation(null);

      final controller = MapController(
        emergencyRepository: mockEmergencyRepo,
        routeRepository: capturingRouteRepo,
        locationService: mockLocationService,
      );

      await controller.loadMapData();

      expect(controller.userLocation, isNull);
      expect(controller.isLocationUnavailable, isTrue);
      expect(controller.locationStatusMessage, contains('timed out'));
    });

    test('6. Refresh action updates coordinates when device moves', () async {
      // Step A: Device at location 1
      const initialLat = 26.9124;
      const initialLng = 75.7873;
      mockLocationService.setPermissionStatus(LocationPermissionStatus.granted);
      mockLocationService.setServiceEnabled(true);
      mockLocationService.setMockLocation(LocationSnapshot(
        latitude: initialLat,
        longitude: initialLng,
        accuracyMeters: 5.0,
        capturedAt: DateTime.now(),
        source: LocationSource.gps,
        isCurrent: true,
      ));

      final controller = MapController(
        emergencyRepository: mockEmergencyRepo,
        routeRepository: capturingRouteRepo,
        locationService: mockLocationService,
      );

      await controller.loadMapData();
      expect(controller.userLocation!.latitude, equals(initialLat));
      expect(capturingRouteRepo.lastOriginLat, equals(initialLat));

      // Step B: Device moves to location 2
      const movedLat = 26.9200;
      const movedLng = 75.7950;
      mockLocationService.setMockLocation(LocationSnapshot(
        latitude: movedLat,
        longitude: movedLng,
        accuracyMeters: 4.2,
        capturedAt: DateTime.now(),
        source: LocationSource.gps,
        isCurrent: true,
      ));

      // User triggers refresh
      await controller.refreshLocation();

      expect(controller.userLocation!.latitude, equals(movedLat));
      expect(controller.userLocation!.longitude, equals(movedLng));
      expect(capturingRouteRepo.lastOriginLat, equals(movedLat));
      expect(capturingRouteRepo.lastOriginLng, equals(movedLng));
    });
  });

  group('MapScreen Widget Presentation Tests', () {
    late MockEmergencyRepository mockEmergencyRepo;
    late CapturingRouteRepository capturingRouteRepo;
    late MockLocationService mockLocationService;

    setUp(() {
      mockEmergencyRepo = MockEmergencyRepository(isSimulatedOnline: true);
      capturingRouteRepo = CapturingRouteRepository();
      mockLocationService = MockLocationService();
    });

    Widget createTestApp(MapController controller) {
      return MaterialApp(
        home: ChangeNotifierProvider<MapController>.value(
          value: controller,
          child: const MapScreen(),
        ),
      );
    }

    testWidgets('Renders Current GPS coordinates with accuracy pill when live fix active', (tester) async {
      const realLat = 13.0827;
      const realLng = 80.2707;
      mockLocationService.setPermissionStatus(LocationPermissionStatus.granted);
      mockLocationService.setServiceEnabled(true);
      mockLocationService.setMockLocation(LocationSnapshot(
        latitude: realLat,
        longitude: realLng,
        accuracyMeters: 9.2,
        capturedAt: DateTime.now(),
        source: LocationSource.gps,
        isCurrent: true,
      ));

      final controller = MapController(
        emergencyRepository: mockEmergencyRepo,
        routeRepository: capturingRouteRepo,
        locationService: mockLocationService,
      );

      await tester.pumpWidget(createTestApp(controller));
      await tester.pumpAndSettle();

      // Check current GPS location pill
      expect(find.textContaining('Current GPS: 13.0827, 80.2707'), findsOneWidget);
      expect(find.textContaining('±9.2m'), findsOneWidget);
      expect(find.textContaining('Map Centered: 13.0827, 80.2707'), findsOneWidget);
      expect(find.text('Centered on live device GPS coordinates'), findsOneWidget);
    });

    testWidgets('Renders Last-known coordinates and distinguishes from current GPS', (tester) async {
      mockLocationService.setPermissionStatus(LocationPermissionStatus.denied);
      mockLocationService.setServiceEnabled(true);
      mockLocationService.setMockLocation(null);
      mockLocationService.setLastKnownLocation(LocationSnapshot(
        latitude: 22.5726,
        longitude: 88.3639,
        accuracyMeters: 30.0,
        capturedAt: DateTime.now().subtract(const Duration(minutes: 45)),
        source: LocationSource.lastKnown,
        isCurrent: false,
      ));

      final controller = MapController(
        emergencyRepository: mockEmergencyRepo,
        routeRepository: capturingRouteRepo,
        locationService: mockLocationService,
      );

      await tester.pumpWidget(createTestApp(controller));
      await tester.pumpAndSettle();

      // Last known is explicitly shown
      expect(find.textContaining('Last-known: 22.5726, 88.3639'), findsOneWidget);
      expect(find.text('Centered on last-known cached coordinates'), findsOneWidget);
      // Current GPS must NOT be shown
      expect(find.textContaining('Current GPS'), findsNothing);
    });

    testWidgets('Renders Location unavailable when no coordinates are present', (tester) async {
      mockLocationService.setPermissionStatus(LocationPermissionStatus.denied);
      mockLocationService.setServiceEnabled(true);
      mockLocationService.setMockLocation(null);
      mockLocationService.setLastKnownLocation(null);

      final controller = MapController(
        emergencyRepository: mockEmergencyRepo,
        routeRepository: capturingRouteRepo,
        locationService: mockLocationService,
      );

      await tester.pumpWidget(createTestApp(controller));
      await tester.pumpAndSettle();

      expect(find.text('Location unavailable — live GPS required'), findsOneWidget);
      expect(find.text('Route Calculation Standby'), findsOneWidget);
      expect(find.text('Grant Permission'), findsOneWidget);
    });

    testWidgets('Renders Enable GPS action when location services are disabled', (tester) async {
      mockLocationService.setServiceEnabled(false);
      mockLocationService.setMockLocation(null);
      mockLocationService.setLastKnownLocation(null);

      final controller = MapController(
        emergencyRepository: mockEmergencyRepo,
        routeRepository: capturingRouteRepo,
        locationService: mockLocationService,
      );

      await tester.pumpWidget(createTestApp(controller));
      await tester.pumpAndSettle();

      expect(find.text('Device GPS / Location Services are turned off.'), findsOneWidget);
      expect(find.text('Enable GPS'), findsOneWidget);
    });
  });
}

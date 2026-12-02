import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/core/config/app_config.dart';
import 'package:mobile_app/core/errors/app_exception.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/home/home_controller.dart';
import 'package:mobile_app/features/report_emergency/report_emergency_controller.dart';
import 'package:mobile_app/features/settings/citizen_session.dart';
import 'package:mobile_app/main.dart' show CitizenEntry;
import 'package:mobile_app/mock/mock_alert_repository.dart';
import 'package:mobile_app/mock/mock_emergency_repository.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:mobile_app/services/photo_service.dart';

class _PromptingLocationService extends MockLocationService {
  bool requestedPermission = false;
  LocationPermissionStatus currentPerm = LocationPermissionStatus.denied;
  LocationPermissionStatus afterRequestPerm = LocationPermissionStatus.granted;

  @override
  Future<LocationPermissionStatus> checkPermission() async => currentPerm;

  @override
  Future<LocationPermissionStatus> requestPermission() async {
    requestedPermission = true;
    currentPerm = afterRequestPerm;
    return afterRequestPerm;
  }

  @override
  Future<LocationSnapshot?> getCurrentLocation({
    Duration timeout = const Duration(seconds: 10),
  }) async {
    if (currentPerm != LocationPermissionStatus.granted) return null;
    return super.getCurrentLocation(timeout: timeout);
  }
}

void main() {
  test('AppConfig defaults BACKEND_URL to port 3000 instead of stale 3030', () {
    expect(AppConfig.defaultDevelopmentBaseUrl, 'http://127.0.0.1:3000/api');
  });

  test('LocationService.isValidCoordinate rejects (0, 0) and out-of-range coordinates', () {
    expect(LocationService.isValidCoordinate(0, 0), isFalse);
    expect(LocationService.isValidCoordinate(91, 77.2), isFalse);
    expect(LocationService.isValidCoordinate(28.6, 181), isFalse);
    expect(LocationService.isValidCoordinate(28.6139, 77.2090), isTrue);

    final reportController = ReportEmergencyController(
      emergencyRepository: MockEmergencyRepository(isSimulatedOnline: true),
      locationService: MockLocationService(),
      photoService: MockPhotoService(),
    );
    reportController.setManualCoordinates(0, 0);
    expect(reportController.location, isNull);
    expect(reportController.errorMessage, isNotNull);

    reportController.setManualCoordinates(28.6139, 77.2090);
    expect(reportController.location?.latitude, 28.6139);
    expect(reportController.errorMessage, isNull);
  });

  test('HomeController.prepareQuickSosLocation requests permission and falls back to lastKnown on GPS timeout', () async {
    final locationService = _PromptingLocationService();
    final controller = HomeController(
      emergencyRepository: MockEmergencyRepository(isSimulatedOnline: true),
      alertRepository: MockAlertRepository(),
      locationService: locationService,
    );

    final firstFix = await controller.prepareQuickSosLocation();
    expect(locationService.requestedPermission, isTrue);
    expect(firstFix, isNotNull);
    expect(firstFix!.isCurrent, isTrue);

    locationService.setSimulateTimeout(true);
    locationService.setLastKnownLocation(
      LocationSnapshot(
        latitude: 28.6200,
        longitude: 77.2100,
        capturedAt: DateTime.now().subtract(const Duration(minutes: 2)),
        source: LocationSource.gps,
        isCurrent: true,
      ),
    );
    final fallbackFix = await controller.prepareQuickSosLocation();
    expect(fallbackFix, isNotNull);
    expect(fallbackFix!.source, LocationSource.lastKnown);
    expect(fallbackFix.isCurrent, isFalse);
  });

  test('ApiClient maps TLS, Handshake, and HttpException cleanly to NetworkException', () async {
    for (final error in [
      const HandshakeException('cert failed'),
      const TlsException('tls error'),
      const HttpException('broken pipe'),
    ]) {
      final api = ApiClient(
        baseUrl: 'https://example.invalid/api',
        client: MockClient((_) async => throw error),
      );
      await expectLater(
        () => api.citizenAuthPost('/api/v1/auth/login', web: false, body: {}),
        throwsA(isA<NetworkException>().having((e) => e.code, 'code', 'NETWORK_ERROR')),
      );
      api.dispose();
    }
  });

  test('CitizenSession allows private LAN HTTP in debug mode while rejecting unencrypted public hosts', () async {
    final privateLanApi = ApiClient(
      baseUrl: 'http://192.168.1.42:3000/api',
      client: MockClient((_) async => http.Response('{"success":false,"error":{"message":"Unauthorized"}}', 401)),
    );
    final privateSession = CitizenSession(privateLanApi, web: false);
    await privateSession.signIn('citizen@example.com', 'valid-password-15');
    expect(privateSession.error, isNot('Citizen sign-in requires a secure connection.'));

    final publicHttpApi = ApiClient(
      baseUrl: 'http://public.example.com/api',
      client: MockClient((_) async => http.Response('{}', 200)),
    );
    final publicSession = CitizenSession(publicHttpApi, web: false);
    await publicSession.signIn('citizen@example.com', 'valid-password-15');
    expect(publicSession.error, 'Citizen sign-in requires a secure connection.');
  });

  testWidgets('CitizenEntry disables debugShowCheckedModeBanner on MaterialApp', (tester) async {
    await tester.pumpWidget(
      CitizenEntry(config: AppConfig.development(baseUrl: 'https://example.invalid/api')),
    );
    await tester.pump();
    final materialApp = tester.widget<MaterialApp>(find.byType(MaterialApp).first);
    expect(materialApp.debugShowCheckedModeBanner, isFalse);
  });
}

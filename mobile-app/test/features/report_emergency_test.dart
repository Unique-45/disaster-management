import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/features/report_emergency/report_emergency_controller.dart';
import 'package:mobile_app/mock/mock_emergency_repository.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/models/sync_state.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:mobile_app/services/photo_service.dart';

void main() {
  group('ReportEmergencyController Tests', () {
    late MockEmergencyRepository mockRepo;
    late MockLocationService mockLocationService;
    late MockPhotoService mockPhotoService;
    late ReportEmergencyController controller;

    setUp(() {
      mockRepo = MockEmergencyRepository(isSimulatedOnline: true);
      mockLocationService = MockLocationService();
      mockPhotoService = MockPhotoService();
      controller = ReportEmergencyController(
        emergencyRepository: mockRepo,
        locationService: mockLocationService,
        photoService: mockPhotoService,
      );
    });

    test('Rejects descriptions that are too short (< 5 characters)', () async {
      controller.setDescription('Help');
      final success = await controller.submitReport();

      expect(success, isFalse);
      expect(controller.errorMessage, contains('at least 5 characters'));
      expect(controller.submissionResult, isNull);
    });

    test('Successfully submits online report and receives server acknowledgement',
        () async {
      controller.setType(EmergencyType.flood);
      controller.setSeverity(Severity.critical);
      controller.setDescription('Severe flood water entering residential buildings.');

      await controller.captureGpsLocation();
      expect(controller.location, isNotNull);
      expect(controller.location!.source, LocationSource.gps);

      final success = await controller.submitReport();

      expect(success, isTrue);
      expect(controller.errorMessage, isNull);
      expect(controller.submissionResult, isNotNull);

      final result = controller.submissionResult!;
      expect(result.syncState, SyncState.serverAcknowledged);
      expect(result.incidentId, isNotNull);
      // Absolute rule: Server acknowledgement is NOT verification!
      expect(result.verificationStatus, VerificationStatus.unverified);
    });

    test('Successfully submits offline report and sets pending sync state',
        () async {
      mockRepo.isSimulatedOnline = false;

      controller.setType(EmergencyType.roadBlockage);
      controller.setSeverity(Severity.moderate);
      controller.setDescription('Large tree fell across two lanes of traffic.');

      final success = await controller.submitReport();

      expect(success, isTrue);
      expect(controller.submissionResult, isNotNull);

      final result = controller.submissionResult!;
      expect(result.syncState, SyncState.pending);
      expect(result.incidentId, isNull);
      expect(result.verificationStatus, VerificationStatus.unverified);
    });
  });
}

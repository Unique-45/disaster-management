import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/features/report_emergency/report_emergency_controller.dart';
import 'package:mobile_app/mock/mock_emergency_repository.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/models/sync_state.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:mobile_app/services/photo_service.dart';
import 'package:mobile_app/services/speech_service.dart';

void main() {
  group('ReportEmergencyController Tests', () {
    late MockEmergencyRepository mockRepo;
    late MockLocationService mockLocationService;
    late MockPhotoService mockPhotoService;
    late MockSpeechService mockSpeechService;
    late ReportEmergencyController controller;

    setUp(() {
      mockRepo = MockEmergencyRepository(isSimulatedOnline: true);
      mockLocationService = MockLocationService();
      mockPhotoService = MockPhotoService();
      mockSpeechService = MockSpeechService();
      controller = ReportEmergencyController(
        emergencyRepository: mockRepo,
        locationService: mockLocationService,
        photoService: mockPhotoService,
        speechService: mockSpeechService,
      );
    });

    test('Rejects descriptions that are too short (< 5 characters)', () async {
      controller.setDescription('Help');
      final success = await controller.submitReport();

      expect(success, isFalse);
      expect(controller.errorMessage, contains('at least 5 characters'));
      expect(controller.submissionResult, isNull);
    });

    test(
      'last-known location stays out of the report until explicitly confirmed',
      () async {
        final candidate = LocationSnapshot(
          latitude: 12.3,
          longitude: 45.6,
          accuracyMeters: 18,
          capturedAt: DateTime.utc(2026, 12, 1),
          source: LocationSource.lastKnown,
          isCurrent: false,
        );
        mockLocationService.setLastKnownLocation(candidate);
        final loaded = await controller.loadLastKnownLocation();
        expect(loaded, isNotNull);
        expect(controller.location, isNull);
        controller.confirmLastKnownLocation(loaded!);
        expect(controller.location?.source, LocationSource.lastKnown);
        expect(controller.location?.capturedAt, candidate.capturedAt);
        expect(
          LocationSnapshot.fromJson(controller.location!.toJson()).isCurrent,
          isFalse,
        );
        controller.clearLocation();
        expect(controller.location, isNull);
      },
    );

    test(
      'Successfully submits online report and receives server acknowledgement',
      () async {
        controller.setType(EmergencyType.flood);
        controller.setSeverity(Severity.critical);
        controller.setDescription(
          'Severe flood water entering residential buildings.',
        );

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
      },
    );

    test(
      'Successfully submits offline report and sets pending sync state',
      () async {
        mockRepo.isSimulatedOnline = false;

        controller.setType(EmergencyType.roadBlockage);
        controller.setSeverity(Severity.moderate);
        controller.setDescription(
          'Large tree fell across two lanes of traffic.',
        );

        final success = await controller.submitReport();

        expect(success, isTrue);
        expect(controller.submissionResult, isNotNull);

        final result = controller.submissionResult!;
        expect(result.syncState, SyncState.pending);
        expect(result.incidentId, isNull);
        expect(result.verificationStatus, VerificationStatus.unverified);
      },
    );

    test('Speech-to-text populates emergency description', () async {
      String transcribed = '';
      await controller.toggleSpeechRecognition(
        onTranscribed: (text) => transcribed = text,
      );

      expect(controller.description, contains('Emergency flood'));
      expect(transcribed, contains('Emergency flood'));
      expect(controller.isListeningSpeech, isTrue);

      await controller.stopSpeechRecognition();
      expect(controller.isListeningSpeech, isFalse);
    });

    test('Submits report with optional additional information', () async {
      controller.setType(EmergencyType.buildingCollapse);
      controller.setDescription('Structural wall collapsed in sector 4');
      controller.setAffectedPeopleCount(5);
      controller.setHasInjuries(true);
      controller.setIsAnyoneTrapped(true);
      controller.setAdditionalNotes('Near community center gate 2');

      final success = await controller.submitReport();
      expect(success, isTrue);
      expect(controller.submissionResult, isNotNull);

      final submittedDesc = controller.submissionResult!.description;
      expect(submittedDesc, contains('People affected: 5'));
      expect(
        submittedDesc,
        contains('Injuries / urgent assistance needed: Yes'),
      );
      expect(submittedDesc, contains('Persons trapped: Yes'));
      expect(submittedDesc, contains('Near community center gate 2'));
    });
    test(
      'Speech-to-text does not duplicate cumulative recognition results',
      () async {
        final streamingSpeech = _StreamingSpeechService();
        final streamController = ReportEmergencyController(
          emergencyRepository: mockRepo,
          locationService: mockLocationService,
          photoService: mockPhotoService,
          speechService: streamingSpeech,
        );

        String lastTranscribed = '';
        await streamController.toggleSpeechRecognition(
          onTranscribed: (text) => lastTranscribed = text,
        );

        // Simulate 3 sequential cumulative updates from speech engine
        streamingSpeech.emit('Water');
        streamingSpeech.emit('Water rising');
        streamingSpeech.emit('Water rising quickly');

        // Must be clean sentence without repeated words/lines
        expect(streamController.description, equals('Water rising quickly'));
        expect(lastTranscribed, equals('Water rising quickly'));
      },
    );
  });
}

class _StreamingSpeechService implements SpeechService {
  Function(String text)? _onResult;

  @override
  bool get isAvailable => true;

  @override
  bool get isListening => true;

  @override
  Future<bool> initialize() async => true;

  @override
  Future<void> startListening({
    required Function(String text) onResult,
    required Function(String error) onError,
    VoidCallback? onDone,
  }) async {
    _onResult = onResult;
  }

  void emit(String text) {
    _onResult?.call(text);
  }

  @override
  Future<void> stopListening() async {}
}

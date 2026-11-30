import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/models/emergency.dart';
import 'package:mobile_app/models/location_snapshot.dart';
import 'package:mobile_app/models/sync_state.dart';

void main() {
  group('EmergencyReport Model & Enum Tests', () {
    test('Serializes to API JSON matching README §6.1 specification', () {
      final now = DateTime.utc(2026, 10, 26, 12, 0, 0);
      final report = EmergencyReport(
        clientReportId: '2f4c2a0d-7a14-4c42-a5e1-9b6dbbf2b001',
        type: EmergencyType.flood,
        severity: Severity.critical,
        description: 'Water is entering houses near the main road.',
        location: LocationSnapshot(
          latitude: 28.6139,
          longitude: 77.2090,
          accuracyMeters: 15.0,
          capturedAt: now,
          source: LocationSource.gps,
          isCurrent: true,
        ),
        createdAt: now,
        updatedAt: now,
      );

      final json = report.toApiJson();

      expect(json['client_report_id'], '2f4c2a0d-7a14-4c42-a5e1-9b6dbbf2b001');
      expect(json['type'], 'FLOOD');
      expect(json['severity'], 'CRITICAL');
      expect(
        json['description'],
        'Water is entering houses near the main road.',
      );
      expect(json['source_channel'], 'MOBILE_APP');
      expect(json['location']['latitude'], 28.6139);
      expect(json['location']['longitude'], 77.2090);
      expect(json['location']['accuracy_meters'], 15.0);
      expect(json['location']['source'], 'GPS');
    });

    test('Maps enums safely and handles unknown strings gracefully', () {
      expect(EmergencyType.fromString('FLOOD'), EmergencyType.flood);
      expect(EmergencyType.fromString('UNKNOWN_EVENT'), EmergencyType.other);

      expect(Severity.fromString('CRITICAL'), Severity.critical);
      expect(Severity.fromString('UNRECOGNIZED'), Severity.unknown);

      expect(
        VerificationStatus.fromString('UNVERIFIED'),
        VerificationStatus.unverified,
      );
      expect(
        VerificationStatus.fromString('VERIFIED'),
        VerificationStatus.verified,
      );
      expect(
        VerificationStatus.fromString('NEW_STATUS'),
        VerificationStatus.unknown,
      );

      expect(SyncState.fromString('PENDING'), SyncState.pending);
      expect(
        SyncState.fromString('SERVER_ACKNOWLEDGED'),
        SyncState.serverAcknowledged,
      );
      expect(SyncState.fromString('INVALID'), SyncState.localOnly);
    });

    test('Preserves clientReportId across copyWith and retries', () {
      final original = EmergencyReport(
        clientReportId: 'fixed_client_uuid_123',
        type: EmergencyType.fire,
        severity: Severity.high,
        description: 'Smoke reported from warehouse roof',
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
        syncState: SyncState.pending,
      );

      final updated = original.copyWith(
        incidentId: 'inc_999999',
        syncState: SyncState.serverAcknowledged,
      );

      expect(updated.clientReportId, 'fixed_client_uuid_123');
      expect(updated.incidentId, 'inc_999999');
      expect(updated.syncState, SyncState.serverAcknowledged);
      expect(updated.verificationStatus, VerificationStatus.unverified);
    });
  });
}

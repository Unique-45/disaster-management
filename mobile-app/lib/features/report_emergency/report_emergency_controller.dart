import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../../data/repositories/emergency_repository.dart';
import '../../models/emergency.dart';
import '../../models/location_snapshot.dart';
import '../../models/sync_state.dart';
import '../../services/location_service.dart';
import '../../services/photo_service.dart';

class ReportEmergencyController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  final LocationService _locationService;
  final PhotoService _photoService;
  final _uuid = const Uuid();

  EmergencyType _type = EmergencyType.flood;
  Severity _severity = Severity.high;
  String _description = '';
  LocationSnapshot? _location;
  String? _photoLocalPath;
  bool _isManualLocation = false;

  bool _isSubmitting = false;
  bool _isCapturingLocation = false;
  String? _errorMessage;
  EmergencyReport? _submissionResult;

  ReportEmergencyController({
    required EmergencyRepository emergencyRepository,
    required LocationService locationService,
    required PhotoService photoService,
  }) : _emergencyRepo = emergencyRepository,
       // ignore: prefer_initializing_formals
       _locationService = locationService,
       // ignore: prefer_initializing_formals
       _photoService = photoService;

  EmergencyType get type => _type;
  Severity get severity => _severity;
  String get description => _description;
  LocationSnapshot? get location => _location;
  String? get photoLocalPath => _photoLocalPath;
  bool get isSubmitting => _isSubmitting;
  bool get isCapturingLocation => _isCapturingLocation;
  String? get errorMessage => _errorMessage;
  EmergencyReport? get submissionResult => _submissionResult;
  bool get isManualLocation => _isManualLocation;

  void setType(EmergencyType type) {
    _type = type;
    notifyListeners();
  }

  void setSeverity(Severity severity) {
    _severity = severity;
    notifyListeners();
  }

  void setDescription(String desc) {
    _description = desc;
    notifyListeners();
  }

  void toggleManualLocation(bool isManual) {
    _isManualLocation = isManual;
    if (isManual) {
      _location = null;
    }
    notifyListeners();
  }

  void setManualCoordinates(double lat, double lng) {
    _location = LocationSnapshot(
      latitude: lat,
      longitude: lng,
      accuracyMeters: null,
      capturedAt: DateTime.now(),
      source: LocationSource.manual,
      isCurrent: true,
    );
    notifyListeners();
  }

  Future<void> captureGpsLocation() async {
    _isCapturingLocation = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final perm = await _locationService.requestPermission();
      if (perm == LocationPermissionStatus.granted) {
        final loc = await _locationService.getCurrentLocation();
        _location = loc;
        _isManualLocation = false;
      } else {
        _errorMessage = 'Location permission was denied. You may enter location manually or submit without coordinates.';
      }
    } catch (e) {
      _errorMessage = 'Could not access GPS. Please verify location settings.';
    } finally {
      _isCapturingLocation = false;
      notifyListeners();
    }
  }

  Future<void> attachPhoto() async {
    final result = await _photoService.pickPhoto();
    if (result.isSuccess && result.localFilePath != null) {
      _photoLocalPath = result.localFilePath;
      notifyListeners();
    } else if (result.errorMessage != null) {
      _errorMessage = result.errorMessage;
      notifyListeners();
    }
  }

  void removePhoto() {
    _photoLocalPath = null;
    notifyListeners();
  }

  Future<bool> submitReport() async {
    if (_description.trim().length < 5) {
      _errorMessage = 'Please provide a clear description of the emergency (at least 5 characters).';
      notifyListeners();
      return false;
    }

    _isSubmitting = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final clientReportId = _uuid.v4(); // Stable UUID v4 per README §6.1
      final now = DateTime.now();

      final report = EmergencyReport(
        clientReportId: clientReportId,
        type: _type,
        severity: _severity,
        description: _description.trim(),
        location: _location,
        photoLocalPath: _photoLocalPath,
        createdAt: now,
        updatedAt: now,
        syncState: SyncState.localOnly, // Will be updated by repository
        verificationStatus: VerificationStatus.unverified,
        incidentStatus: IncidentStatus.reported,
      );

      final result = await _emergencyRepo.createReport(report);
      _submissionResult = result;
      return true;
    } catch (e) {
      _errorMessage = 'Failed to record emergency: ${e.toString()}';
      return false;
    } finally {
      _isSubmitting = false;
      notifyListeners();
    }
  }

  void reset() {
    _type = EmergencyType.flood;
    _severity = Severity.high;
    _description = '';
    _location = null;
    _photoLocalPath = null;
    _isManualLocation = false;
    _errorMessage = null;
    _submissionResult = null;
    notifyListeners();
  }
}

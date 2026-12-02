import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../../data/repositories/emergency_repository.dart';
import '../../models/emergency.dart';
import '../../models/location_snapshot.dart';
import '../../models/sync_state.dart';
import '../../services/location_service.dart';
import '../../services/photo_service.dart';
import '../../services/speech_service.dart';

class ReportEmergencyController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  final LocationService _locationService;
  final PhotoService _photoService;
  final SpeechService? _speechService;
  final _uuid = const Uuid();

  EmergencyType _type = EmergencyType.flood;
  Severity _severity = Severity.high;
  String _description = '';
  LocationSnapshot? _location;
  String? _photoLocalPath;
  bool _isManualLocation = false;

  // Additional optional emergency information (§4.D)
  int? _affectedPeopleCount;
  bool _hasInjuries = false;
  bool _isAnyoneTrapped = false;
  String _additionalNotes = '';

  // Speech-to-text state (§4.C)
  bool _isListeningSpeech = false;
  String _initialTextBeforeSpeech = '';

  bool _isSubmitting = false;
  bool _isCapturingLocation = false;
  LocationPermissionStatus? _lastPermissionStatus;
  String? _errorMessage;
  EmergencyReport? _submissionResult;

  ReportEmergencyController({
    required EmergencyRepository emergencyRepository,
    required LocationService locationService,
    required PhotoService photoService,
    SpeechService? speechService,
  }) : _emergencyRepo = emergencyRepository,
       // ignore: prefer_initializing_formals
       _locationService = locationService,
       // ignore: prefer_initializing_formals
       _photoService = photoService,
       _speechService = speechService;

  EmergencyType get type => _type;
  Severity get severity => _severity;
  String get description => _description;
  LocationSnapshot? get location => _location;
  String? get photoLocalPath => _photoLocalPath;
  bool get isSubmitting => _isSubmitting;
  bool get isCapturingLocation => _isCapturingLocation;
  LocationPermissionStatus? get lastPermissionStatus => _lastPermissionStatus;
  String? get errorMessage => _errorMessage;
  EmergencyReport? get submissionResult => _submissionResult;
  bool get isManualLocation => _isManualLocation;

  int? get affectedPeopleCount => _affectedPeopleCount;
  bool get hasInjuries => _hasInjuries;
  bool get isAnyoneTrapped => _isAnyoneTrapped;
  String get additionalNotes => _additionalNotes;
  bool get isListeningSpeech => _isListeningSpeech;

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

  void setAffectedPeopleCount(int? count) {
    _affectedPeopleCount = count;
    notifyListeners();
  }

  void setHasInjuries(bool val) {
    _hasInjuries = val;
    notifyListeners();
  }

  void setIsAnyoneTrapped(bool val) {
    _isAnyoneTrapped = val;
    notifyListeners();
  }

  void setAdditionalNotes(String notes) {
    _additionalNotes = notes;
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
    if (!LocationService.isValidCoordinate(lat, lng)) {
      _errorMessage =
          'Enter valid non-zero latitude (-90..90) and longitude (-180..180).';
      notifyListeners();
      return;
    }
    _errorMessage = null;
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

  Future<bool> openLocationSettings() => _locationService.openLocationSettings();
  Future<bool> openAppSettings() => _locationService.openAppSettings();

  /// Retrieves current GPS location after permission is granted, falling back to last known location.
  /// If neither is available, user can still submit manually or without location (§4.B).
  Future<void> captureGpsLocation() async {
    _isCapturingLocation = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final perm = await _locationService.requestPermission();
      _lastPermissionStatus = perm;
      if (perm == LocationPermissionStatus.granted) {
        final loc = await _locationService.getCurrentLocation();
        if (loc != null &&
            LocationService.isValidCoordinate(loc.latitude, loc.longitude)) {
          _location = loc;
          _isManualLocation = false;
        } else {
          final lastKnown = await _locationService.getLastKnownLocation();
          if (lastKnown != null &&
              LocationService.isValidCoordinate(
                lastKnown.latitude,
                lastKnown.longitude,
              )) {
            _location = lastKnown;
            _isManualLocation = false;
            _errorMessage =
                'Current GPS fix unavailable; attached last known coordinates (${lastKnown.ageDescription}).';
          } else {
            _location = null;
            _isManualLocation = false;
            _errorMessage =
                'GPS location is currently unavailable. You may enter coordinates manually or continue without coordinates.';
          }
        }
      } else {
        _location = null;
        _errorMessage = perm == LocationPermissionStatus.servicesDisabled
            ? 'Device GPS services are disabled. Enable Location Services or enter coordinates manually.'
            : perm == LocationPermissionStatus.permanentlyDenied
            ? 'Location permission is permanently denied. Open App Settings to enable GPS or enter coordinates manually.'
            : 'Location permission was denied. You may enter coordinates manually or submit without coordinates.';
      }
    } catch (e) {
      _errorMessage =
          'Could not access GPS. Please verify location settings or continue without coordinates.';
    } finally {
      _isCapturingLocation = false;
      notifyListeners();
    }
  }

  /// Toggles speech-to-text recording (§4.C).
  /// Calls [onTranscribed] whenever words are recognized so UI controllers can update.
  Future<void> toggleSpeechRecognition({
    required Function(String speechText) onTranscribed,
  }) async {
    if (_speechService == null) {
      _errorMessage =
          'Speech recognition service is not available on this platform. Manual typing is available.';
      notifyListeners();
      return;
    }

    if (_isListeningSpeech) {
      await _speechService.stopListening();
      _isListeningSpeech = false;
      notifyListeners();
    } else {
      _isListeningSpeech = true;
      _errorMessage = null;
      _initialTextBeforeSpeech = _description.trim();
      notifyListeners();

      await _speechService.startListening(
        onResult: (words) {
          final trimmed = words.trim();
          if (trimmed.isNotEmpty) {
            // speech_to_text emits cumulative recognized speech for the active session.
            // Replace the active speech segment against the base text rather than appending,
            // preventing word/phrase duplication.
            final updated = _initialTextBeforeSpeech.isEmpty
                ? trimmed
                : '$_initialTextBeforeSpeech $trimmed';
            _description = updated;
            onTranscribed(updated);
            notifyListeners();
          }
        },
        onError: (err) {
          _errorMessage = err;
          _isListeningSpeech = false;
          notifyListeners();
        },
        onDone: () {
          _isListeningSpeech = false;
          notifyListeners();
        },
      );
    }
  }

  Future<void> stopSpeechRecognition() async {
    final speech = _speechService;
    if (speech != null && _isListeningSpeech) {
      await speech.stopListening();
      _isListeningSpeech = false;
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
      _errorMessage =
          'Please provide a clear description of the emergency (at least 5 characters).';
      notifyListeners();
      return false;
    }

    _isSubmitting = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final clientReportId = _uuid.v4(); // Stable UUID v4 per README §6.1
      final now = DateTime.now();

      // Build composite description with optional supplementary details (§4.D)
      final descBuffer = StringBuffer(_description.trim());
      final hasExtra =
          _affectedPeopleCount != null ||
          _hasInjuries ||
          _isAnyoneTrapped ||
          _additionalNotes.trim().isNotEmpty;

      if (hasExtra) {
        descBuffer.writeln('\n\n[Additional Information]');
        if (_affectedPeopleCount != null) {
          descBuffer.writeln('• People affected: $_affectedPeopleCount');
        }
        if (_hasInjuries) {
          descBuffer.writeln('• Injuries / urgent assistance needed: Yes');
        }
        if (_isAnyoneTrapped) {
          descBuffer.writeln('• Persons trapped: Yes');
        }
        if (_additionalNotes.trim().isNotEmpty) {
          descBuffer.writeln('• Notes: ${_additionalNotes.trim()}');
        }
      }

      final report = EmergencyReport(
        clientReportId: clientReportId,
        type: _type,
        severity: _severity,
        description: descBuffer.toString().trim(),
        location: _location,
        photoLocalPath: _photoLocalPath,
        createdAt: now,
        updatedAt: now,
        syncState: SyncState.localOnly, // Updated by repository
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
    _affectedPeopleCount = null;
    _hasInjuries = false;
    _isAnyoneTrapped = false;
    _additionalNotes = '';
    _isListeningSpeech = false;
    _initialTextBeforeSpeech = '';
    _errorMessage = null;
    _submissionResult = null;
    notifyListeners();
  }
}

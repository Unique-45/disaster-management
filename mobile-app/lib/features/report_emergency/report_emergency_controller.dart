import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';
import 'package:uuid/uuid.dart';

import '../../core/errors/app_exception.dart';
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
  int _draftRevision = 0;

  EmergencyType _type = EmergencyType.flood;
  Severity _severity = Severity.high;
  String _description = '';
  LocationSnapshot? _location;
  String? _photoLocalPath;
  Uint8List? _photoBytes;
  String? _photoError;
  bool _isPickingPhoto = false;
  bool _isManualLocation = false;
  bool _locationEdited = false;
  bool _typeEdited = false;
  bool _severityEdited = false;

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
  String? _errorMessage;
  EmergencyReport? _submissionResult;
  EmergencyReport? _unconfirmedSubmission;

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
  Uint8List? get photoBytes => _photoBytes;
  String? get photoError => _photoError;
  bool get isPickingPhoto => _isPickingPhoto;
  bool get isSubmitting => _isSubmitting;
  bool get isCapturingLocation => _isCapturingLocation;
  String? get errorMessage => _errorMessage;
  EmergencyReport? get submissionResult => _submissionResult;
  bool get isManualLocation => _isManualLocation;

  int? get affectedPeopleCount => _affectedPeopleCount;
  bool get hasInjuries => _hasInjuries;
  bool get isAnyoneTrapped => _isAnyoneTrapped;
  String get additionalNotes => _additionalNotes;
  bool get isListeningSpeech => _isListeningSpeech;

  void prefillSos({
    LocationSnapshot? location,
    EmergencyType? type,
    Severity? severity,
  }) {
    var changed = false;
    if (!_locationEdited && location != null && _location != location) {
      _location = location;
      changed = true;
    }
    if (!_typeEdited && type != null && type != _type) {
      _type = type;
      changed = true;
    }
    if (!_severityEdited && severity != null && severity != _severity) {
      _severity = severity;
      changed = true;
    }
    if (changed) notifyListeners();
  }

  void setType(EmergencyType type) {
    _typeEdited = true;
    _type = type;
    notifyListeners();
  }

  void setSeverity(Severity severity) {
    _severityEdited = true;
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
    _locationEdited = true;
    _isManualLocation = isManual;
    if (isManual) {
      _location = null;
    }
    notifyListeners();
  }

  void setManualCoordinates(double lat, double lng) {
    _locationEdited = true;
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

  /// Retrieves current GPS location after permission is granted.
  /// If neither is available, user can still submit without location (§4.B).
  Future<void> captureGpsLocation() async {
    if (_isCapturingLocation) return;
    final draft = _draftRevision;
    _locationEdited = true;
    _isCapturingLocation = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final perm = await _locationService.requestPermission();
      if (draft != _draftRevision) return;
      if (perm == LocationPermissionStatus.granted) {
        final loc = await _locationService.getCurrentLocation();
        if (draft != _draftRevision) return;
        final age = loc == null
            ? null
            : DateTime.now().difference(loc.capturedAt);
        final current =
            loc != null &&
            loc.isCurrent &&
            loc.source == LocationSource.gps &&
            age != null &&
            !age.isNegative &&
            age <= const Duration(minutes: 5);
        _location = current ? loc : null;
        _isManualLocation = false;
        if (!current) {
          _errorMessage =
              'GPS location is currently unavailable. You may enter coordinates manually or continue without coordinates.';
        }
      } else {
        _location = null;
        _errorMessage =
            'Location permission was denied. You may enter coordinates manually or submit without coordinates.';
      }
    } catch (_) {
      if (draft == _draftRevision) {
        _errorMessage =
            'Could not access GPS. Please verify location settings or continue without coordinates.';
      }
    } finally {
      if (draft == _draftRevision) {
        _isCapturingLocation = false;
        notifyListeners();
      }
    }
  }

  Future<LocationSnapshot?> loadLastKnownLocation() async {
    if (_isCapturingLocation) return null;
    _isCapturingLocation = true;
    _errorMessage = null;
    notifyListeners();
    try {
      if (await _locationService.requestPermission() ==
          LocationPermissionStatus.granted) {
        final location = await _locationService.getLastKnownLocation();
        if (location != null &&
            location.latitude.abs() <= 90 &&
            location.longitude.abs() <= 180) {
          return location;
        }
      }
      _errorMessage = 'No permitted last-known location is available.';
      return null;
    } catch (_) {
      _errorMessage = 'Could not read the last-known location.';
      return null;
    } finally {
      _isCapturingLocation = false;
      notifyListeners();
    }
  }

  void confirmLastKnownLocation(LocationSnapshot location) {
    _locationEdited = true;
    _location = LocationSnapshot(
      latitude: location.latitude,
      longitude: location.longitude,
      accuracyMeters: location.accuracyMeters,
      capturedAt: location.capturedAt,
      source: LocationSource.lastKnown,
      isCurrent: false,
    );
    _isManualLocation = false;
    notifyListeners();
  }

  void clearLocation() {
    _locationEdited = true;
    _location = null;
    _errorMessage = null;
    notifyListeners();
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

  Future<void> attachPhoto({
    ImageSource source = ImageSource.gallery,
    Future<PhotoSelectionResult> Function()? capture,
  }) async {
    if (_isPickingPhoto) return;
    final draft = _draftRevision;
    _isPickingPhoto = true;
    _photoError = null;
    notifyListeners();
    try {
      final result = await (capture?.call() ?? _photoService.pickPhoto(source: source));
      if (draft != _draftRevision) return;
      if (result.isSuccess) {
        _photoLocalPath = result.localFilePath;
        _photoBytes = result.bytes;
      }
      _photoError = result.errorMessage;
    } finally {
      if (draft == _draftRevision) {
        _isPickingPhoto = false;
        notifyListeners();
      }
    }
  }

  void removePhoto() {
    _photoLocalPath = null;
    _photoBytes = null;
    _photoError = null;
    notifyListeners();
  }

  Future<bool> submitReport() async {
    if (_isSubmitting || _isPickingPhoto) return false;
    if (_description.trim().length < 5) {
      _errorMessage =
          'Please provide a clear description of the emergency (at least 5 characters).';
      notifyListeners();
      return false;
    }

    _isSubmitting = true;
    _submissionResult = null;
    _errorMessage = null;
    notifyListeners();

    try {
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

      final description = descBuffer.toString().trim();
      final photo = _photoBytes == null ? null : base64Encode(_photoBytes!);
      final previous = _unconfirmedSubmission;
      final unchanged =
          previous != null &&
          previous.type == _type &&
          previous.severity == _severity &&
          previous.description == description &&
          previous.location == _location &&
          previous.photoLocalPath == _photoLocalPath &&
          previous.photo?.base64 == photo;
      final report = unchanged
          ? previous
          : EmergencyReport(
              clientReportId: _uuid.v4(),
              type: _type,
              severity: _severity,
              description: description,
              location: _location,
              photoLocalPath: _photoLocalPath,
              photo: photo == null ? null : EmergencyPhoto(base64: photo),
              createdAt: now,
              updatedAt: now,
              syncState: SyncState.localOnly, // Updated by repository
              verificationStatus: VerificationStatus.unverified,
              incidentStatus: IncidentStatus.reported,
            );

      _unconfirmedSubmission = report;
      final result = await _emergencyRepo.createReport(report);
      _unconfirmedSubmission = null;
      _submissionResult = result;
      return true;
    } catch (e) {
      _errorMessage = e is AppException
          ? e.message
          : 'The report could not be submitted. Try again.';
      return false;
    } finally {
      _isSubmitting = false;
      notifyListeners();
    }
  }

  Future<void> retryPhoto() async {
    final report = _submissionResult;
    if (_isSubmitting || report == null || report.photo?.canRetry != true) {
      return;
    }
    _isSubmitting = true;
    notifyListeners();
    try {
      _submissionResult = await _emergencyRepo.createReport(report);
    } finally {
      _isSubmitting = false;
      notifyListeners();
    }
  }

  void reset({bool sharedSos = false}) {
    _draftRevision++;
    _isCapturingLocation = false;
    _isPickingPhoto = false;
    _locationEdited = false;
    _typeEdited = false;
    _severityEdited = false;
    _type = sharedSos ? EmergencyType.other : EmergencyType.flood;
    _severity = sharedSos ? Severity.unknown : Severity.high;
    _description = '';
    _location = null;
    _photoLocalPath = null;
    _photoBytes = null;
    _photoError = null;
    _isManualLocation = false;
    _affectedPeopleCount = null;
    _hasInjuries = false;
    _isAnyoneTrapped = false;
    _additionalNotes = '';
    _isListeningSpeech = false;
    _initialTextBeforeSpeech = '';
    _errorMessage = null;
    _submissionResult = null;
    _unconfirmedSubmission = null;
    notifyListeners();
  }
}

import 'package:flutter/foundation.dart';
import 'package:speech_to_text/speech_to_text.dart' as stt;

abstract class SpeechService {
  Future<bool> initialize();
  bool get isAvailable;
  bool get isListening;
  Future<void> startListening({
    required Function(String text) onResult,
    required Function(String error) onError,
    VoidCallback? onDone,
  });
  Future<void> stopListening();
}

/// Production implementation backed by the speech_to_text plugin.
/// Gracefully handles permission denial, service absence, and platform limits.
class AppSpeechService implements SpeechService {
  final stt.SpeechToText _speech = stt.SpeechToText();
  bool _isAvailable = false;
  Function(String text)? _currentOnResult;
  Function(String error)? _currentOnError;
  VoidCallback? _currentOnDone;

  @override
  bool get isAvailable => _isAvailable;

  @override
  bool get isListening => _speech.isListening;

  @override
  Future<bool> initialize() async {
    try {
      _isAvailable = await _speech.initialize(
        onError: (val) {
          debugPrint('Speech recognition error: ${val.errorMsg}');
          _currentOnError?.call(val.errorMsg);
        },
        onStatus: (val) {
          debugPrint('Speech recognition status: $val');
          if (val == 'done' || val == 'notListening') {
            _currentOnDone?.call();
          }
        },
      );
      return _isAvailable;
    } catch (e) {
      _isAvailable = false;
      return false;
    }
  }

  @override
  Future<void> startListening({
    required Function(String text) onResult,
    required Function(String error) onError,
    VoidCallback? onDone,
  }) async {
    _currentOnResult = onResult;
    _currentOnError = onError;
    _currentOnDone = onDone;

    try {
      if (!_isAvailable) {
        final ok = await initialize();
        if (!ok) {
          onError(
            'Speech recognition is unavailable or microphone permission was denied. You can still type the description manually.',
          );
          return;
        }
      }

      await _speech.listen(
        onResult: (result) {
          if (result.recognizedWords.isNotEmpty) {
            _currentOnResult?.call(result.recognizedWords);
          }
        },
        listenOptions: stt.SpeechListenOptions(
          listenMode: stt.ListenMode.dictation,
          cancelOnError: true,
          partialResults: true,
        ),
      );
    } catch (e) {
      onError('Voice input error: $e. You can type the description manually.');
    }
  }

  @override
  Future<void> stopListening() async {
    try {
      if (_speech.isListening) {
        await _speech.stop();
      }
    } catch (_) {}
    _currentOnDone?.call();
  }
}

/// Simulated mock speech service for widget and unit testing.
class MockSpeechService implements SpeechService {
  bool _isListening = false;
  String simulatedSpeech = 'Emergency flood rising rapidly near main street';

  @override
  bool get isAvailable => true;

  @override
  bool get isListening => _isListening;

  @override
  Future<bool> initialize() async => true;

  @override
  Future<void> startListening({
    required Function(String text) onResult,
    required Function(String error) onError,
    VoidCallback? onDone,
  }) async {
    _isListening = true;
    onResult(simulatedSpeech);
  }

  @override
  Future<void> stopListening() async {
    _isListening = false;
  }
}

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';

import '../../services/photo_service.dart';

Future<PhotoSelectionResult> captureBrowserPhoto(BuildContext context) async {
  final file = await openBrowserCamera(context);
  if (file == null) return PhotoSelectionResult.cancelled();
  try {
    final bytes = await readReportPhoto(file);
    return PhotoSelectionResult(
      isSuccess: true,
      bytes: bytes,
      fileSizeBytes: bytes.length,
    );
  } on FormatException catch (error) {
    return PhotoSelectionResult.failure(error.message);
  } catch (_) {
    return PhotoSelectionResult.failure('Could not read the captured photo.');
  }
}

Future<XFile?> openBrowserCamera(BuildContext context) => showDialog<XFile>(
  context: context,
  builder: (_) => const _BrowserPhotoCapture(),
);

class _BrowserPhotoCapture extends StatefulWidget {
  const _BrowserPhotoCapture();

  @override
  State<_BrowserPhotoCapture> createState() => _BrowserPhotoCaptureState();
}

class _BrowserPhotoCaptureState extends State<_BrowserPhotoCapture> {
  CameraController? _camera;
  bool _capturing = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _open();
  }

  Future<void> _open() async {
    CameraController? pending;
    try {
      final cameras = await availableCameras().timeout(
        const Duration(seconds: 15),
      );
      if (!mounted) return;
      if (cameras.isEmpty) throw StateError('Camera unavailable');
      final device =
          cameras
              .where((d) => d.lensDirection == CameraLensDirection.back)
              .firstOrNull ??
          cameras.first;
      pending = CameraController(
        device,
        ResolutionPreset.high,
        enableAudio: false,
      );
      await pending.initialize().timeout(const Duration(seconds: 15));
      if (!mounted) {
        await pending.dispose();
        return;
      }
      setState(() => _camera = pending);
    } catch (_) {
      if (mounted) {
        setState(
          () => _message =
              'Camera unavailable. Allow camera access in your browser, or choose a photo.',
        );
      }
      try {
        await pending?.dispose();
      } catch (_) {
        // The camera did not finish opening.
      }
    }
  }

  Future<void> _take() async {
    final camera = _camera;
    if (camera == null || _capturing) return;
    setState(() => _capturing = true);
    try {
      final photo = await camera.takePicture();
      if (mounted) Navigator.pop(context, photo);
    } catch (_) {
      if (mounted) {
        setState(() {
          _capturing = false;
          _message =
              'The photo could not be captured. Try again or choose a photo.';
        });
      }
    }
  }

  @override
  void dispose() {
    _camera?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Take photo'),
    content: SizedBox(
      width: 400,
      child: _message != null
          ? Text(_message!)
          : _camera == null
          ? const Center(heightFactor: 2, child: CircularProgressIndicator())
          : AspectRatio(
              aspectRatio: _camera!.value.aspectRatio,
              child: CameraPreview(_camera!),
            ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Close'),
      ),
      FilledButton(
        onPressed: _camera == null || _capturing ? null : _take,
        child: const Text('Capture photo'),
      ),
    ],
  );
}

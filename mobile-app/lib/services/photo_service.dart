import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';
import 'package:image/image.dart' as image;

const reportPhotoLimitBytes = 600000;
const photoSelectionLimitBytes = 10000000;

String photoSizeInMb(int length) =>
    length < 10000 ? '<0.01 MB' : '${(length / 1000000).toStringAsFixed(2)} MB';

Future<Uint8List> readReportPhoto(XFile file) async {
  const sizeError = FormatException('Choose a photo up to 10 MB.');
  if (await file.length() > photoSelectionLimitBytes) throw sizeError;
  final bytes = await file.readAsBytes();
  if (bytes.length > photoSelectionLimitBytes) throw sizeError;
  final jpeg =
      bytes.length >= 3 &&
      bytes[0] == 255 &&
      bytes[1] == 216 &&
      bytes[2] == 255;
  final png =
      bytes.length >= 8 &&
      listEquals(bytes.sublist(0, 8), const [137, 80, 78, 71, 13, 10, 26, 10]);
  if (!jpeg && !png) throw const FormatException('Choose a JPEG or PNG image.');
  try {
    final info = (jpeg ? image.JpegDecoder() : image.PngDecoder()).startDecode(
      bytes,
    );
    if (info == null) {
      throw const FormatException('The photograph cannot be read.');
    }
    final pixels = info.width * info.height;
    if (pixels <= 0 || pixels > 32000000) {
      throw const FormatException(
        'Choose a photograph with at most 32 megapixels.',
      );
    }
    if (bytes.length <= reportPhotoLimitBytes && pixels <= 12000000) {
      return bytes;
    }
  } on FormatException {
    rethrow;
  } catch (_) {
    throw const FormatException('The photograph cannot be read.');
  }
  final reduced = await compute(_reduceReportPhoto, bytes);
  if (reduced != null) return reduced;
  throw const FormatException(
    'The photo could not be reduced. Choose another image.',
  );
}

Uint8List? _reduceReportPhoto(Uint8List bytes) {
  try {
    final decoder = bytes[0] == 255 ? image.JpegDecoder() : image.PngDecoder();
    final decoded = decoder.decode(bytes);
    if (decoded == null) return null;
    final oriented = image.bakeOrientation(decoded);
    oriented.exif.clear();
    for (final edge in [2200, 1700, 1200, 900, 640]) {
      final limit = oriented.width > oriented.height
          ? oriented.width
          : oriented.height;
      final resized = limit <= edge
          ? oriented
          : image.copyResize(
              oriented,
              width: oriented.width >= oriented.height ? edge : null,
              height: oriented.height > oriented.width ? edge : null,
              interpolation: image.Interpolation.average,
            );
      final output = image.encodeJpg(
        resized,
        quality: 82,
        chroma: image.JpegChroma.yuv420,
      );
      if (output.length <= reportPhotoLimitBytes) return output;
    }
  } catch (_) {
    return null;
  }
  return null;
}

class PhotoSelectionResult {
  final String? localFilePath;
  final int? fileSizeBytes;
  final Uint8List? bytes;
  final bool isSuccess;
  final String? errorMessage;

  const PhotoSelectionResult({
    this.localFilePath,
    this.fileSizeBytes,
    this.bytes,
    required this.isSuccess,
    this.errorMessage,
  });

  factory PhotoSelectionResult.success(String path, int size) {
    return PhotoSelectionResult(
      localFilePath: path,
      fileSizeBytes: size,
      isSuccess: true,
    );
  }

  factory PhotoSelectionResult.cancelled() {
    return const PhotoSelectionResult(isSuccess: false);
  }

  factory PhotoSelectionResult.failure(String error) {
    return PhotoSelectionResult(isSuccess: false, errorMessage: error);
  }
}

abstract class PhotoService {
  Future<PhotoSelectionResult> pickPhoto({
    ImageSource source = ImageSource.gallery,
  });
}

class MockPhotoService implements PhotoService {
  @override
  Future<PhotoSelectionResult> pickPhoto({
    ImageSource source = ImageSource.gallery,
  }) async {
    // Returns a dummy local path for UI development
    return PhotoSelectionResult.success(
      '/data/user/0/com.disastermanagement/cache/sample_photo.jpg',
      150 * 1024,
    );
  }
}

class DevicePhotoService implements PhotoService {
  DevicePhotoService({ImagePicker? picker}) : _picker = picker ?? ImagePicker();
  final ImagePicker _picker;

  @override
  Future<PhotoSelectionResult> pickPhoto({
    ImageSource source = ImageSource.gallery,
  }) async {
    try {
      final file = await _picker.pickImage(
        source: source,
        requestFullMetadata: false,
      );
      if (file == null) return PhotoSelectionResult.cancelled();
      final bytes = await readReportPhoto(file);
      return PhotoSelectionResult(
        fileSizeBytes: bytes.length,
        bytes: bytes,
        isSuccess: true,
      );
    } on FormatException catch (error) {
      return PhotoSelectionResult.failure(error.message);
    } catch (_) {
      return PhotoSelectionResult.failure(
        'Could not open the photo picker. Check device permissions.',
      );
    }
  }
}

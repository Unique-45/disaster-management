class PhotoSelectionResult {
  final String? localFilePath;
  final int? fileSizeBytes;
  final bool isSuccess;
  final String? errorMessage;

  const PhotoSelectionResult({
    this.localFilePath,
    this.fileSizeBytes,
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
  Future<PhotoSelectionResult> pickPhoto();
  Future<void> deleteLocalPhoto(String localPath);
}

class MockPhotoService implements PhotoService {
  @override
  Future<PhotoSelectionResult> pickPhoto() async {
    // Returns a dummy local path for UI development
    return PhotoSelectionResult.success(
      '/data/user/0/com.disastermanagement/cache/sample_photo.jpg',
      150 * 1024,
    );
  }

  @override
  Future<void> deleteLocalPhoto(String localPath) async {
    // No-op for mock
  }
}

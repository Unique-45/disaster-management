sealed class AppException implements Exception {
  final String message;
  final String? code;
  final Object? cause;

  const AppException(this.message, {this.code, this.cause});

  @override
  String toString() => '$runtimeType: $message (code: $code)';
}

class NetworkException extends AppException {
  const NetworkException(super.message, {super.code, super.cause});
}

class TimeoutException extends AppException {
  const TimeoutException(super.message, {super.code, super.cause});
}

class ServerException extends AppException {
  final int statusCode;
  const ServerException(
    super.message, {
    required this.statusCode,
    super.code,
    super.cause,
  });
}

class ValidationException extends AppException {
  final Map<String, List<String>> fieldErrors;
  const ValidationException(
    super.message, {
    this.fieldErrors = const {},
    super.code,
  });
}

class StorageException extends AppException {
  const StorageException(super.message, {super.code, super.cause});
}

class PermissionException extends AppException {
  const PermissionException(super.message, {super.code});
}

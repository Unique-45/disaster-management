import '../../core/errors/app_exception.dart';

String alertFailureMessage(Object error) => switch (error) {
  TimeoutException() ||
  ServerException(statusCode: 504) => 'The alert request timed out.',
  NetworkException() => 'Unable to connect to the alert service.',
  ServerException(statusCode: 401) => 'Sign in to view alerts.',
  ServerException(statusCode: 403) =>
    'Your account cannot access this alert feed.',
  ServerException(statusCode: >= 500) => 'The alert service is unavailable.',
  FormatException() ||
  TypeError() ||
  ServerException(
    statusCode: >= 200 && < 300,
  ) => 'The alert service returned an invalid response.',
  _ => 'Unable to refresh alerts.',
};

bool isAlertAccessFailure(Object error) =>
    error is ServerException && const {401, 403}.contains(error.statusCode);

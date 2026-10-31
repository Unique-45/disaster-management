import 'dart:async' as async;
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../../core/constants/app_constants.dart';
import '../../core/errors/app_exception.dart';

class ApiClient {
  final String baseUrl;
  final http.Client _client;
  String? _authToken;
  bool isSimulatedOffline;

  ApiClient({
    required this.baseUrl,
    http.Client? client,
    String? initialToken,
    this.isSimulatedOffline = false,
  })  : _client = client ?? http.Client(),
        _authToken = initialToken;

  void setAuthToken(String? token) {
    _authToken = token;
  }

  void clearAuthToken() {
    _authToken = null;
  }

  String? get authToken => _authToken;

  Map<String, String> _buildHeaders() {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (_authToken != null && _authToken!.isNotEmpty) {
      headers['Authorization'] = 'Bearer $_authToken';
    }
    return headers;
  }

  Uri _buildUri(String path, [Map<String, String>? queryParams]) {
    // If path starts with /api and baseUrl already ends with /api, avoid duplication
    String cleanBase = baseUrl;
    if (cleanBase.endsWith('/')) {
      cleanBase = cleanBase.substring(0, cleanBase.length - 1);
    }

    String cleanPath = path;
    if (!cleanPath.startsWith('/')) {
      cleanPath = '/$cleanPath';
    }

    if (cleanBase.endsWith('/api') && cleanPath.startsWith('/api/')) {
      cleanPath = cleanPath.substring(4);
    }

    final fullUrl = '$cleanBase$cleanPath';
    final parsedUri = Uri.parse(fullUrl);

    if (queryParams != null && queryParams.isNotEmpty) {
      return parsedUri.replace(
        queryParameters: {
          ...parsedUri.queryParameters,
          ...queryParams,
        },
      );
    }

    return parsedUri;
  }

  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, String>? queryParams,
    Duration timeout = AppConstants.apiTimeout,
  }) async {
    if (isSimulatedOffline) {
      throw const NetworkException('Simulated offline mode is active. Network request blocked.');
    }
    final uri = _buildUri(path, queryParams);
    try {
      final response = await _client
          .get(uri, headers: _buildHeaders())
          .timeout(timeout);
      return _handleResponse(response);
    } on async.TimeoutException catch (e) {
      throw TimeoutException(
        'Request to $path timed out after ${timeout.inSeconds} seconds',
        cause: e,
      );
    } on SocketException catch (e) {
      throw NetworkException(
        'Unable to reach backend at $baseUrl. Check network connection.',
        cause: e,
      );
    } on http.ClientException catch (e) {
      throw NetworkException('HTTP client error: ${e.message}', cause: e);
    }
  }

  Future<Map<String, dynamic>> post(
    String path, {
    dynamic body,
    Duration timeout = AppConstants.apiTimeout,
  }) async {
    if (isSimulatedOffline) {
      throw const NetworkException('Simulated offline mode is active. Network request blocked.');
    }
    final uri = _buildUri(path);
    try {
      final response = await _client
          .post(
            uri,
            headers: _buildHeaders(),
            body: body != null ? jsonEncode(body) : null,
          )
          .timeout(timeout);
      return _handleResponse(response);
    } on async.TimeoutException catch (e) {
      throw TimeoutException(
        'Request to $path timed out after ${timeout.inSeconds} seconds',
        cause: e,
      );
    } on SocketException catch (e) {
      throw NetworkException(
        'Unable to reach backend at $baseUrl. Check network connection.',
        cause: e,
      );
    } on http.ClientException catch (e) {
      throw NetworkException('HTTP client error: ${e.message}', cause: e);
    }
  }

  Future<Map<String, dynamic>> patch(
    String path, {
    dynamic body,
    Duration timeout = AppConstants.apiTimeout,
  }) async {
    if (isSimulatedOffline) {
      throw const NetworkException('Simulated offline mode is active. Network request blocked.');
    }
    final uri = _buildUri(path);
    try {
      final response = await _client
          .patch(
            uri,
            headers: _buildHeaders(),
            body: body != null ? jsonEncode(body) : null,
          )
          .timeout(timeout);
      return _handleResponse(response);
    } on async.TimeoutException catch (e) {
      throw TimeoutException(
        'Request to $path timed out after ${timeout.inSeconds} seconds',
        cause: e,
      );
    } on SocketException catch (e) {
      throw NetworkException(
        'Unable to reach backend at $baseUrl. Check network connection.',
        cause: e,
      );
    } on http.ClientException catch (e) {
      throw NetworkException('HTTP client error: ${e.message}', cause: e);
    }
  }

  Map<String, dynamic> _handleResponse(http.Response response) {
    Map<String, dynamic> body;
    try {
      body = response.body.isNotEmpty
          ? jsonDecode(response.body) as Map<String, dynamic>
          : <String, dynamic>{};
    } catch (e) {
      throw ServerException(
        'Failed to parse JSON server response: ${response.body}',
        statusCode: response.statusCode,
        cause: e,
      );
    }

    if (response.statusCode >= 200 && response.statusCode < 300) {
      return body;
    }

    final errorObj = body['error'];
    String message = 'Server error occurred';
    String? code;
    Map<String, List<String>> fieldErrors = {};

    if (errorObj is Map<String, dynamic>) {
      message = errorObj['message'] as String? ?? message;
      code = errorObj['code'] as String?;

      if (errorObj['details'] is List) {
        for (final detail in errorObj['details']) {
          if (detail is Map<String, dynamic> && detail['field'] != null) {
            final field = detail['field'].toString();
            final msg = detail['message']?.toString() ?? 'Invalid value';
            fieldErrors.putIfAbsent(field, () => []).add(msg);
          }
        }
      }
    }

    if (response.statusCode == 400) {
      throw ValidationException(
        message,
        code: code ?? 'VALIDATION_ERROR',
        fieldErrors: fieldErrors,
      );
    }

    throw ServerException(
      message,
      statusCode: response.statusCode,
      code: code ?? 'HTTP_${response.statusCode}',
    );
  }

  void dispose() {
    _client.close();
  }
}

import 'dart:async' as async;
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../../core/constants/app_constants.dart';
import '../../core/errors/app_exception.dart';

class ApiPostResponse {
  static final _structuredErrorCode = RegExp(r'^[A-Z][A-Z0-9_]*$');

  final int statusCode;
  final Map<String, dynamic>? body;
  final String? headerRequestId;

  const ApiPostResponse({
    required this.statusCode,
    required this.body,
    required this.headerRequestId,
  });

  bool get isSuccessful => statusCode >= 200 && statusCode < 300;

  String? get bodyRequestId {
    final value = body?['requestId'];
    return value is String && value.trim().isNotEmpty ? value : null;
  }

  bool get hasConsistentRequestId =>
      (body?.containsKey('requestId') != true || bodyRequestId != null) &&
      (headerRequestId == null ||
          bodyRequestId == null ||
          headerRequestId == bodyRequestId);

  String? get requestId =>
      hasConsistentRequestId ? headerRequestId ?? bodyRequestId : null;

  String get errorCode {
    final error = body?['error'];
    final code = error is Map<String, dynamic> ? error['code'] : null;
    return code is String && _structuredErrorCode.hasMatch(code)
        ? code
        : statusCode == 400
        ? 'VALIDATION_ERROR'
        : 'HTTP_$statusCode';
  }
}

class ApiClient {
  final String baseUrl;
  final http.Client _client;
  String? _authToken;
  bool isSimulatedOffline;
  final String? Function()? sessionToken;
  final Future<bool> Function(String)? renewSession;

  ApiClient({
    required this.baseUrl,
    http.Client? client,
    String? initialToken,
    this.isSimulatedOffline = false,
    this.sessionToken,
    this.renewSession,
  }) : _client = client ?? http.Client(),
       _authToken = initialToken;

  void setAuthToken(String? token) {
    _authToken = token;
  }

  void clearAuthToken() {
    _authToken = null;
  }

  String? get authToken => sessionToken == null ? _authToken : sessionToken!();

  Map<String, String> _buildHeaders(String? token) {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (token != null && token.isNotEmpty) {
      headers['Authorization'] = 'Bearer $token';
    }
    return headers;
  }

  Future<http.Response> _authorized(
    Future<http.Response> Function(Map<String, String>) send,
  ) async {
    final original = authToken;
    final response = await send(_buildHeaders(original));
    final renew = renewSession;
    if (response.statusCode != 401 ||
        original == null ||
        renew == null ||
        !await renew(original)) {
      return response;
    }
    final replacement = authToken;
    if (replacement == null) return response;
    return send(_buildHeaders(replacement));
  }

  Future<Map<String, dynamic>> citizenAuthPost(
    String path, {
    Map<String, dynamic>? body,
    required bool web,
    String? sessionId,
  }) async {
    final response = await _client
        .post(
          _buildUri(path),
          headers: {
            ..._buildHeaders(path.endsWith('/session/end') ? _authToken : null),
            if (web) 'X-ResQ-Session': 'web',
            'X-ResQ-Session-Id': ?sessionId,
          },
          body: jsonEncode(body ?? <String, dynamic>{}),
        )
        .timeout(AppConstants.apiTimeout);
    return _handleResponse(response);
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
        queryParameters: {...parsedUri.queryParameters, ...queryParams},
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
      throw const NetworkException(
        'Simulated offline mode is active. Network request blocked.',
      );
    }
    final uri = _buildUri(path, queryParams);
    try {
      final response = await _authorized(
        (headers) => _client.get(uri, headers: headers).timeout(timeout),
      );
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
    final response = await _sendPost(path, body, timeout);
    return _handleResponse(response);
  }

  Future<ApiPostResponse> postWithMetadata(
    String path, {
    dynamic body,
    Duration timeout = AppConstants.apiTimeout,
  }) async {
    final response = await _sendPost(path, body, timeout);
    Map<String, dynamic>? decodedBody;
    try {
      final decoded = jsonDecode(response.body);
      if (decoded is Map<String, dynamic>) decodedBody = decoded;
    } on FormatException {
      // A malformed response has no decoded body. Keep only its HTTP metadata.
    }
    final headerRequestId = response.headers['x-request-id'];
    return ApiPostResponse(
      statusCode: response.statusCode,
      body: decodedBody,
      headerRequestId: headerRequestId?.trim().isNotEmpty == true
          ? headerRequestId
          : null,
    );
  }

  Future<http.Response> _sendPost(
    String path,
    dynamic body,
    Duration timeout,
  ) async {
    if (isSimulatedOffline) {
      throw const NetworkException(
        'Simulated offline mode is active. Network request blocked.',
      );
    }
    final uri = _buildUri(path);
    try {
      return await _authorized(
        (headers) => _client
            .post(
              uri,
              headers: headers,
              body: body != null ? jsonEncode(body) : null,
            )
            .timeout(timeout),
      );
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
      throw const NetworkException(
        'Simulated offline mode is active. Network request blocked.',
      );
    }
    final uri = _buildUri(path);
    try {
      final response = await _authorized(
        (headers) => _client
            .patch(
              uri,
              headers: headers,
              body: body != null ? jsonEncode(body) : null,
            )
            .timeout(timeout),
      );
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
        'Failed to parse JSON server response.',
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

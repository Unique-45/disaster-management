import 'dart:async' as async;
import 'dart:convert';
import 'package:cryptography/cryptography.dart';
import 'package:http/http.dart' as http;
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';

import '../../core/widgets/citizen_scaffold.dart';
import '../../data/remote/api_client.dart';
import 'citizen_credential_store.dart';
import 'citizen_registration.dart';
import 'citizen_password_recovery.dart';
import '../../core/errors/app_exception.dart';

String? citizenEmailLabel(String? email) =>
    email?.toLowerCase().endsWith('@resq-demo.invalid') == true
    ? 'Exercise account'
    : email;

class CitizenSession extends ChangeNotifier {
  CitizenSession(
    this.api, {
    required this.web,
    this.store,
    this.offlineOwnerStore,
  });
  final ApiClient api;
  final bool web;
  final CitizenCredentialStore? store;
  final CitizenCredentialStore? offlineOwnerStore;
  Future<void> Function()? beforeSignOut;
  bool offlineOnly = false;
  async.Timer? _reconnect;
  int _retries = 0;
  Future<String> _fingerprint(String token) async => (await Sha256().hash(
    utf8.encode(token),
  )).bytes.map((v) => v.toRadixString(16).padLeft(2, '0')).join();
  Future<void> _unlockLocalQueue() async {
    if (web ||
        _disposed ||
        _refreshToken == null ||
        offlineOwnerStore == null) {
      return;
    }
    final marker = (await offlineOwnerStore!.read())?.split('/');
    if (marker == null ||
        marker.length != 2 ||
        !RegExp(r'^[0-9a-f-]{36}$').hasMatch(marker.first) ||
        marker.last != await _fingerprint(_refreshToken!)) {
      return;
    }
    userId = marker.first;
    offlineOnly = true;
    error =
        'Offline workspace. Submissions stay on this device until your session reconnects.';
    if (_retries < 10 && !_disposed) {
      _reconnect?.cancel();
      _reconnect = async.Timer(
        Duration(seconds: (5 * (1 << _retries++)).clamp(5, 900)),
        reconnect,
      );
    }
  }

  Future<void> reconnect() async {
    if (!offlineOnly || busy || _disposed) return;
    await (_renewing ??= _refresh().whenComplete(() => _renewing = null));
  }

  String? userId;
  String? email;
  String? sessionId;
  String? error;
  String? _refreshToken;
  bool busy = false;
  bool restoring = false;
  bool _disposed = false;
  Future<bool>? _renewing;

  Future<void> _accept(
    Map<String, dynamic> result, {
    String? loginEmail,
  }) async {
    final data = result['data'];
    final user = data is Map<String, dynamic> ? data['user'] : null;
    final token = data is Map<String, dynamic> ? data['token'] : null;
    final id = user is Map<String, dynamic> ? user['id'] : null;
    final reference = data is Map<String, dynamic> ? data['sessionId'] : null;
    final refresh = data is Map<String, dynamic> ? data['refreshToken'] : null;
    if (result['success'] != true ||
        user?['role'] != 'CITIZEN' ||
        token is! String ||
        token.isEmpty ||
        id is! String ||
        !RegExp(r'^[a-f0-9-]{36}$', caseSensitive: false).hasMatch(id) ||
        reference is! String ||
        (userId != null && userId != id) ||
        (sessionId != null && sessionId != reference) ||
        (!web && (refresh is! String || refresh.isEmpty))) {
      throw const NetworkException('The session response was invalid.');
    }
    if (!web) {
      try {
        await store?.write(refresh as String);
      } catch (_) {
        await _end(
          token: refresh as String,
          reference: reference,
        ).catchError((_) {});
        await _clear();
        throw const NetworkException('Secure session storage is unavailable.');
      }
      _refreshToken = refresh as String;
    }
    if (!web && offlineOwnerStore != null) {
      try {
        await offlineOwnerStore!.write(
          '$id/${await _fingerprint(refresh as String)}',
        );
      } catch (_) {
        /* Online access still has server proof. */
      }
    }
    if (_disposed) return;
    offlineOnly = false;
    _retries = 0;
    _reconnect?.cancel();
    api.setAuthToken(token);
    sessionId = reference;
    userId = id;
    email = loginEmail ?? email;
  }

  bool get _secureEndpoint {
    final uri = Uri.parse(api.baseUrl);
    if (uri.scheme == 'https') return true;
    final loopback = ['localhost', '127.0.0.1', '::1'].contains(uri.host);
    if (web) return loopback && uri.scheme == 'http';
    return kDebugMode &&
        uri.scheme == 'http' &&
        (loopback || uri.host == '10.0.2.2');
  }

  Future<void> restore() async {
    if (!_secureEndpoint) {
      error = 'Citizen sign-in requires a secure connection.';
      return;
    }
    restoring = true;
    try {
      _refreshToken = await store?.read();
      if (web || _refreshToken != null) await _refresh();
    } catch (_) {
      error = 'Secure session storage is unavailable.';
    } finally {
      restoring = false;
      notifyListeners();
    }
  }

  Future<void> signIn(String emailAddress, String password) async {
    if (busy || restoring) return;
    if (!_secureEndpoint) {
      error = 'Citizen sign-in requires a secure connection.';
      notifyListeners();
      return;
    }
    busy = true;
    error = null;
    notifyListeners();
    try {
      final result = await api.citizenAuthPost(
        '/api/v1/auth/login',
        web: web,
        body: {
          'email': emailAddress,
          'password': password,
          'surface': 'citizen',
          'sessionTransport': web ? 'WEB' : 'NATIVE',
        },
      );
      await _accept(result, loginEmail: emailAddress.trim());
    } on AppException catch (failure) {
      error = failure.message;
    } catch (_) {
      error = 'Sign-in is unavailable. Try again when connected.';
    } finally {
      busy = false;
      notifyListeners();
    }
  }

  Future<bool> renew(String rejectedToken) {
    if (busy || userId == null || _disposed) return Future.value(false);
    if (api.authToken != rejectedToken) {
      return Future.value(api.authToken != null);
    }
    return _renewing ??= _refresh().whenComplete(() => _renewing = null);
  }

  Future<bool> _refresh() async {
    final token = _refreshToken;
    if (!web && token == null) return false;
    try {
      final response = await api.citizenAuthPost(
        '/api/v1/auth/refresh',
        web: web,
        sessionId: sessionId,
        body: web ? null : {'token': token},
      );
      await _accept(response);
      return true;
    } on ServerException catch (failure) {
      if (failure.statusCode == 401) {
        try {
          await _clear();
        } catch (_) {
          error = 'Secure session storage is unavailable.';
        }
        if (!restoring && error == null) {
          error = 'Session ended. Sign in again to continue.';
        }
      } else if (failure.statusCode >= 500 && (restoring || offlineOnly)) {
        await _unlockLocalQueue();
      } else if (restoring) {
        error = 'Session could not be restored. Sign in when connected.';
      }
    } catch (failure) {
      if ((restoring || offlineOnly) &&
          (failure is http.ClientException ||
              failure is async.TimeoutException ||
              failure is NetworkException && failure.code == 'NETWORK_ERROR')) {
        await _unlockLocalQueue();
      }
      if (restoring && !offlineOnly) {
        error = 'Session could not be restored. Sign in when connected.';
      }
    }
    notifyListeners();
    return false;
  }

  Future<void> _end({String? token, String? reference}) async {
    final response = await api.citizenAuthPost(
      '/api/v1/auth/session/end',
      web: web,
      sessionId: reference,
      body: web || token == null ? null : {'token': token},
    );
    if (response['success'] != true) {
      throw const NetworkException('Sign-out could not be confirmed.');
    }
  }

  Future<void> _clear() async {
    _reconnect?.cancel();
    offlineOnly = false;
    api.clearAuthToken();
    userId = null;
    email = null;
    sessionId = null;
    _refreshToken = null;
    await store?.delete();
    await offlineOwnerStore?.delete();
  }

  Future<String?> signOut() async {
    if (busy) return 'Another account action is in progress.';
    busy = true;
    try {
      await beforeSignOut?.call();
      await _renewing;
      try {
        await _end(token: _refreshToken, reference: sessionId);
      } on ServerException catch (failure) {
        if (failure.statusCode != 401) rethrow;
      }
      await _clear();
      return null;
    } catch (_) {
      if (!web) {
        try {
          await _clear();
          error = 'Signed out here. Server revocation could not be confirmed.';
          return null;
        } catch (_) {
          error = 'Secure session storage could not be cleared.';
        }
      }
      return 'Sign-out could not be confirmed. Reconnect and try again.';
    } finally {
      busy = false;
      notifyListeners();
    }
  }

  @override
  void notifyListeners() {
    if (!_disposed) super.notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _reconnect?.cancel();
    super.dispose();
  }
}

class CitizenSignIn extends StatefulWidget {
  const CitizenSignIn({super.key, required this.session});
  final CitizenSession session;

  @override
  State<CitizenSignIn> createState() => _CitizenSignInState();
}

class _CitizenSignInState extends State<CitizenSignIn> {
  final email = TextEditingController();
  final password = TextEditingController();
  final form = GlobalKey<FormState>();

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  void submit() {
    if (form.currentState?.validate() != true) return;
    widget.session.signIn(email.text, password.text);
  }

  @override
  Widget build(BuildContext context) {
    return CitizenScaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: CitizenScaffold.pageInsets,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Card(
                margin: EdgeInsets.zero,
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Form(
                    key: form,
                    child: AutofillGroup(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Align(
                            alignment: Alignment.centerLeft,
                            child: Icon(
                              Icons.shield_outlined,
                              size: 48,
                              color: Theme.of(context).colorScheme.primary,
                            ),
                          ),
                          const SizedBox(height: 16),
                          Text(
                            'ResQ-Safe 360',
                            style: Theme.of(context).textTheme.headlineLarge,
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'Sign in to submit emergency reports and follow their status.',
                          ),
                          const SizedBox(height: 28),
                          TextFormField(
                            controller: email,
                            keyboardType: TextInputType.emailAddress,
                            autofillHints: const [AutofillHints.username],
                            decoration: const InputDecoration(
                              labelText: 'Email',
                            ),
                            validator: (value) => value?.contains('@') == true
                                ? null
                                : 'Enter your email.',
                          ),
                          const SizedBox(height: 16),
                          TextFormField(
                            controller: password,
                            obscureText: true,
                            autofillHints: const [AutofillHints.password],
                            decoration: const InputDecoration(
                              labelText: 'Password',
                            ),
                            validator: (value) => value?.isNotEmpty == true
                                ? null
                                : 'Enter your password.',
                            onFieldSubmitted: (_) => submit(),
                          ),
                          if (const bool.fromEnvironment('RESQ_REGISTRATION'))
                            TextButton(
                              onPressed: () async {
                                final completed = await Navigator.push<bool>(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => CitizenPasswordRecovery(
                                      api: widget.session.api,
                                    ),
                                  ),
                                );
                                if (completed == true && context.mounted) {
                                  password.clear();
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    const SnackBar(
                                      content: Text(
                                        'Password changed. Sign in with your new password.',
                                      ),
                                    ),
                                  );
                                }
                              },
                              child: const Text('Forgot password?'),
                            ),
                          if (const bool.fromEnvironment('RESQ_REGISTRATION'))
                            TextButton(
                              onPressed: () => Navigator.push(
                                context,
                                MaterialPageRoute<void>(
                                  builder: (_) => CitizenRegistration(
                                    api: widget.session.api,
                                  ),
                                ),
                              ),
                              child: const Text('Create exercise account'),
                            ),
                          if (widget.session.error case final message?) ...[
                            const SizedBox(height: 16),
                            Semantics(
                              liveRegion: true,
                              child: Text(
                                message,
                                style: TextStyle(
                                  color: Theme.of(context).colorScheme.error,
                                ),
                              ),
                            ),
                          ],
                          const SizedBox(height: 20),
                          FilledButton(
                            onPressed: widget.session.busy ? null : submit,
                            child: Text(
                              widget.session.busy ? 'Signing in…' : 'Sign in',
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

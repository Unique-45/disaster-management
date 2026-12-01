import 'package:flutter/material.dart';

import '../../data/remote/api_client.dart';
import 'citizen_registration.dart';
import '../../core/errors/app_exception.dart';

class CitizenSession extends ChangeNotifier {
  CitizenSession(this.api);
  final ApiClient api;
  String? userId;
  String? email;
  String? error;
  bool busy = false;

  Future<void> signIn(String emailAddress, String password) async {
    if (busy) return;
    busy = true;
    error = null;
    notifyListeners();
    try {
      final result = await api.post(
        '/api/v1/auth/login',
        body: {
          'email': emailAddress,
          'password': password,
          'surface': 'citizen',
        },
      );
      final data = result['data'];
      final user = data is Map<String, dynamic> ? data['user'] : null;
      final token = data is Map<String, dynamic> ? data['token'] : null;
      final id = user is Map<String, dynamic> ? user['id'] : null;
      if (result['success'] != true ||
          user?['role'] != 'CITIZEN' ||
          token is! String ||
          token.isEmpty ||
          id is! String ||
          !RegExp(r'^[a-f0-9-]{36}$', caseSensitive: false).hasMatch(id)) {
        throw const NetworkException('The sign-in response was invalid.');
      }
      api.setAuthToken(token);
      email = emailAddress.trim();
      userId = id;
    } on AppException catch (failure) {
      error = failure.message;
    } catch (_) {
      error = 'Sign-in is unavailable. Try again when connected.';
    } finally {
      busy = false;
      notifyListeners();
    }
  }

  Future<String?> signOut() async {
    if (busy) return 'Another account action is in progress.';
    busy = true;
    try {
      await api.post('/api/v1/auth/logout');
    } on ServerException catch (failure) {
      if (failure.statusCode != 401) return failure.message;
    } on AppException catch (failure) {
      return failure.message;
    } catch (_) {
      return 'Sign-out could not be confirmed. Reconnect and try again.';
    } finally {
      busy = false;
    }
    api.clearAuthToken();
    userId = null;
    email = null;
    notifyListeners();
    return null;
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
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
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
                        decoration: const InputDecoration(labelText: 'Email'),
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
                          onPressed: () => Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                              builder: (_) =>
                                  CitizenRegistration(api: widget.session.api),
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
    );
  }
}

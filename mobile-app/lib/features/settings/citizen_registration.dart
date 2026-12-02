import 'package:flutter/material.dart';

import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';

class CitizenRegistration extends StatefulWidget {
  const CitizenRegistration({super.key, required this.api});
  final ApiClient api;

  @override
  State<CitizenRegistration> createState() => _CitizenRegistrationState();
}

class _CitizenRegistrationState extends State<CitizenRegistration> {
  final email = TextEditingController();
  final password = TextEditingController();
  final token = TextEditingController();
  bool verify = false;
  bool busy = false;
  bool verified = false;
  String message = '';

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    token.dispose();
    super.dispose();
  }

  static final _emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

  Future<void> submit(String action) async {
    if (busy) return;
    final trimmedEmail = email.text.trim();
    if (action != 'verify-email' &&
        (!_emailPattern.hasMatch(trimmedEmail) ||
            password.text.runes.length < 15)) {
      setState(
        () => message =
            'Enter a valid email address and a password of at least 15 characters.',
      );
      return;
    }
    setState(() {
      busy = true;
      message = '';
    });
    try {
      final result = await widget.api.post(
        '/api/v1/auth/$action',
        body: action == 'verify-email'
            ? {'token': token.text.trim()}
            : {'email': trimmedEmail, 'password': password.text},
      );
      if (!mounted) return;
      final data = result['data'];
      if (result['success'] != true ||
          data is! Map ||
          (action == 'verify-email' && data['emailVerified'] != true)) {
        throw const NetworkException(
          'The server response could not be confirmed.',
        );
      }
      setState(() {
        verify = true;
        verified = action == 'verify-email';
        message = verified
            ? 'Email verified. An administrator must activate your account before sign-in.'
            : 'Registration request received. Enter your verification token to confirm your email.';
      });
    } on AppException catch (error) {
      if (mounted) setState(() => message = error.message);
    } catch (_) {
      if (mounted) {
        setState(
          () => message =
              'Account service unavailable. Try again when connected.',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Create citizen account')),
    body: ListView(
      padding: const EdgeInsets.all(24),
      children: [
        if (!verify) ...[
          TextField(
            controller: email,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(
              labelText: 'Email address',
              hintText: 'citizen@example.com',
            ),
          ),
          TextField(
            controller: password,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: 'Password (15 characters minimum)',
            ),
          ),
          FilledButton(
            onPressed: busy ? null : () => submit('register'),
            child: const Text('Register'),
          ),
          TextButton(
            onPressed: busy ? null : () => submit('resend-verification'),
            child: const Text('Resend verification for an existing request'),
          ),
          TextButton(
            onPressed: busy ? null : () => setState(() => verify = true),
            child: const Text('Enter an existing token'),
          ),
        ] else if (!verified) ...[
          TextField(
            controller: token,
            autocorrect: false,
            decoration: const InputDecoration(labelText: 'Verification token'),
          ),
          FilledButton(
            onPressed: busy ? null : () => submit('verify-email'),
            child: const Text('Verify email'),
          ),
          TextButton(
            onPressed: busy ? null : () => submit('resend-verification'),
            child: const Text('Request another token'),
          ),
        ],
        if (message.isNotEmpty)
          Semantics(liveRegion: true, child: Text(message)),
        if (verified)
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Back to sign-in'),
          ),
      ],
    ),
  );
}

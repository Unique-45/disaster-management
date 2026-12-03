import 'package:flutter/material.dart';

import '../../core/widgets/citizen_page.dart';
import '../../core/widgets/citizen_scaffold.dart';
import '../../core/errors/app_exception.dart';
import '../../data/remote/api_client.dart';

class CitizenPasswordRecovery extends StatefulWidget {
  const CitizenPasswordRecovery({super.key, required this.api});
  final ApiClient api;

  @override
  State<CitizenPasswordRecovery> createState() =>
      _CitizenPasswordRecoveryState();
}

class _CitizenPasswordRecoveryState extends State<CitizenPasswordRecovery> {
  final email = TextEditingController();
  final token = TextEditingController();
  final password = TextEditingController();
  bool busy = false;
  String message = '';

  @override
  void dispose() {
    email.dispose();
    token.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> submit({required bool complete}) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = '';
    });
    try {
      final action = complete ? 'complete' : 'request';
      final response = await widget.api.post(
        '/api/v1/auth/password-reset/$action',
        body: complete
            ? {'token': token.text.trim(), 'password': password.text}
            : {'email': email.text.trim()},
      );
      if (!mounted) return;
      final data = response['data'];
      if (response['success'] != true ||
          data is! Map ||
          (complete && data['passwordReset'] != true)) {
        throw const NetworkException(
          'The reset response could not be confirmed.',
        );
      }
      if (complete) {
        Navigator.pop(context, true);
        return;
      }
      message =
          'If the account is eligible, reset instructions will be available in the private exercise mailbox. Use the latest token within 15 minutes.';
    } on AppException catch (error) {
      if (mounted) message = error.message;
    } catch (_) {
      if (mounted) message = 'Password recovery is temporarily unavailable.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: CitizenAppBar(title: const Text('Reset password')),
    body: CitizenPage(
      children: [
        TextField(
          controller: email,
          enabled: !busy,
          keyboardType: TextInputType.emailAddress,
          decoration: const InputDecoration(labelText: 'Verified email'),
        ),
        TextButton(
          onPressed: busy ? null : () => submit(complete: false),
          child: const Text('Request reset token'),
        ),
        TextField(
          controller: token,
          enabled: !busy,
          autocorrect: false,
          enableSuggestions: false,
          decoration: const InputDecoration(labelText: 'Reset token'),
        ),
        TextField(
          controller: password,
          enabled: !busy,
          obscureText: true,
          decoration: const InputDecoration(
            labelText: 'New password (15 characters minimum)',
          ),
        ),
        FilledButton(
          onPressed: busy ? null : () => submit(complete: true),
          child: const Text('Save new password'),
        ),
        if (message.isNotEmpty)
          Semantics(liveRegion: true, child: Text(message)),
      ],
    ),
  );
}

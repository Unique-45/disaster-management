import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../../data/remote/api_client.dart';

class SosFollowups extends StatefulWidget {
  const SosFollowups({
    super.key,
    required this.incidentId,
    required this.api,
    required this.closed,
  });
  final String incidentId;
  final ApiClient api;
  final bool closed;

  @override
  State<SosFollowups> createState() => _SosFollowupsState();
}

class _SosFollowupsState extends State<SosFollowups> {
  final _text = TextEditingController();
  List<Map<String, dynamic>>? _items;
  String? _result;
  bool _sending = false;
  bool _loadFailed = false;
  String? _submissionId;
  String? _submittedText;

  String get _path => '/api/v1/emergencies/${widget.incidentId}/followups';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final response = await widget.api.get(_path);
      final items = response['data']?['items'];
      if (response['success'] != true || items is! List) {
        throw const FormatException();
      }
      final history = items.cast<Map<String, dynamic>>().toList();
      if (mounted) {
        setState(() {
          _items = history;
          _loadFailed = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _items = null;
          _loadFailed = true;
        });
      }
    }
  }

  Future<void> _send() async {
    final message = _text.text.trim();
    if (_sending || message.isEmpty) return;
    if (_submissionId == null || message != _submittedText) {
      _submissionId = const Uuid().v4();
      _submittedText = message;
    }
    setState(() {
      _sending = true;
      _result = null;
    });
    try {
      final response = await widget.api.post(
        _path,
        body: {'submissionId': _submissionId, 'message': message},
      );
      final receipt = response['data'];
      if (response['success'] != true ||
          receipt is! Map ||
          receipt['incidentId'] != widget.incidentId ||
          receipt['submissionId'] != _submissionId ||
          receipt['committed'] != true ||
          DateTime.tryParse(receipt['receivedAt']?.toString() ?? '') == null) {
        throw const FormatException();
      }
      if (!mounted) return;
      _text.clear();
      _submissionId = null;
      _submittedText = null;
      setState(() => _result = 'Backend received your update.');
      await _load();
    } catch (_) {
      if (mounted) {
        setState(
          () => _result =
              'Receipt unconfirmed. Keep this screen open and retry the same update, or refresh its history.',
        );
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text('Reporter updates', style: Theme.of(context).textTheme.titleMedium),
      if (_loadFailed) const Text('Update history unavailable.'),
      if (_items != null && _items!.isEmpty) const Text('No updates recorded.'),
      for (final item in _items ?? <Map<String, dynamic>>[])
        Text('${item['receivedAt']} · ${item['message']}'),
      TextButton(
        onPressed: _sending ? null : _load,
        child: const Text('Refresh latest updates'),
      ),
      if (!widget.closed && _items != null) ...[
        TextField(
          controller: _text,
          enabled: !_sending,
          maxLength: 1000,
          minLines: 1,
          maxLines: 4,
          decoration: const InputDecoration(
            labelText: 'Additional SOS information',
          ),
        ),
        FilledButton(
          onPressed: _sending ? null : _send,
          child: const Text('Send update'),
        ),
      ],
      if (_result != null) Text(_result!),
    ],
  );
}

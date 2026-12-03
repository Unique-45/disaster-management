import 'dart:async';
import 'dart:convert';
import 'dart:io';

import '../../core/widgets/citizen_scaffold.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:provider/provider.dart';

import '../../data/remote/api_client.dart';

class LearningScreen extends StatefulWidget {
  const LearningScreen({super.key, this.resolveCache});

  final Future<File?> Function(String origin)? resolveCache;

  @override
  State<LearningScreen> createState() => _LearningScreenState();
}

class _LearningScreenState extends State<LearningScreen>
    with WidgetsBindingObserver {
  Map<String, dynamic>? catalog;
  bool busy = true;
  bool cached = false;
  bool cacheFailed = false;
  Timer? expiry;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    load();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    expiry?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && !busy) {
      setState(() {});
      updateExpiry();
      if (ModalRoute.of(context)?.isCurrent == true) load();
    }
  }

  Future<File?> cacheFile(String origin) async {
    if (kIsWeb) return null;
    final root = await getApplicationSupportDirectory();
    final key = base64Url.encode(utf8.encode(origin)).replaceAll('=', '');
    return File('${root.path}/learning-$key.json');
  }

  Future<void> load() async {
    setState(() {
      busy = true;
      cacheFailed = false;
    });
    final api = context.read<ApiClient>();
    File? file;
    Map<String, dynamic>? data;
    var fromDisk = false;
    try {
      file = await (widget.resolveCache ?? cacheFile)(
        api.baseUrl,
      ).timeout(const Duration(seconds: 2));
    } catch (_) {
      cacheFailed = true;
    }
    try {
      final result = await api.get('/api/v1/learning');
      if (result['success'] != true) throw const FormatException();
      data = {
        ...readCatalog(result['data']),
        'checkedAt': DateTime.now().toUtc().toIso8601String(),
      };
      if (file != null) {
        try {
          final temporary = File('${file.path}.tmp');
          await temporary.writeAsString(jsonEncode(data), flush: true);
          await temporary.rename(file.path);
        } catch (_) {
          cacheFailed = true;
        }
      }
    } catch (_) {
      try {
        if (file != null && await file.length() <= 512 * 1024) {
          data = readCatalog(jsonDecode(await file.readAsString()));
          fromDisk = true;
        }
      } catch (_) {
        // A missing or unreadable copy leaves the catalog unavailable.
      }
    }
    if (!mounted) return;
    setState(() {
      catalog = data;
      cached = fromDisk;
      busy = false;
    });
    updateExpiry();
  }

  Map<String, dynamic> readCatalog(Object? value) {
    if (value is! Map<String, dynamic> ||
        value['enabled'] is! bool ||
        value['lessons'] is! List) {
      throw const FormatException();
    }
    return value;
  }

  void updateExpiry() {
    expiry?.cancel();
    final now = DateTime.now();
    DateTime? next;
    for (final lesson
        in (catalog?['lessons'] as List? ?? []).whereType<Map>()) {
      final end = DateTime.tryParse(lesson['expiresAt']?.toString() ?? '');
      if (end != null &&
          end.isAfter(now) &&
          (next == null || end.isBefore(next))) {
        next = end;
      }
    }
    if (next != null) {
      expiry = Timer(next.difference(now), () {
        if (!mounted) return;
        setState(() {});
        updateExpiry();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final lessons = (catalog?['lessons'] as List? ?? []).whereType<Map>().where(
      (item) {
        final end = DateTime.tryParse(item['expiresAt']?.toString() ?? '');
        final reviewed = DateTime.tryParse(item['reviewedAt']?.toString() ?? '');
        return end != null && end.isAfter(now) &&
            reviewed != null && !reviewed.isAfter(now);
      },
    ).toList();
    return CitizenScaffold(
      appBar: CitizenAppBar(
        title: const Text('Safety learning centre'),
        actions: [
          IconButton(
            onPressed: busy ? null : load,
            tooltip: 'Refresh lessons',
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: ListView(
        padding: CitizenScaffold.pageInsets,
        children: [
          const Text(
            'These materials supplement official emergency guidance. Rely on professional training and situation-specific advice where needed. In an emergency, contact local emergency services and follow instructions from authorized responders.',
          ),
          if (busy) const LinearProgressIndicator(),
          if (cached)
            const Text('Saved lessons · updates are unavailable offline'),
          if (cacheFailed)
            const Text('Offline saving is unavailable on this device.'),
          if (catalog?['version'] != null)
            Text('Content version ${catalog!['version']}'),
          if (cached)
            Text(catalog?['checkedAt'] == null
                ? 'Last online check unavailable for this saved copy.'
                : 'Last online check ${catalog!['checkedAt']}'),
          if (lessons.isEmpty && !busy)
            const Text('No current reviewed lessons are available.'),
          for (final lesson in lessons)
            ExpansionTile(
              title: Text(lesson['title'].toString()),
              subtitle: Text(
                '${lesson['locale']} · Reviewed ${lesson['reviewedAt']} · Expires ${lesson['expiresAt']}',
              ),
              children: [
                for (final entry in (lesson['content'] as List? ?? []))
                  ListTile(
                    title: Text(
                      lesson['format'] == 'CHECKLIST'
                          ? '• $entry'
                          : entry.toString(),
                    ),
                  ),
                ListTile(
                  title: const Text('Source and review'),
                  subtitle: Text(
                    '${lesson['source']}\n${lesson['reviewerReference']}',
                  ),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

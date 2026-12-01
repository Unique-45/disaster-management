import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart' show kIsWeb;

import '../../models/emergency.dart';

abstract class LocalReportStore {
  Future<List<EmergencyReport>> loadReports();
  Future<void> saveReports(List<EmergencyReport> reports);
  Future<void> clear();
}

/// In-memory store used on Flutter Web or during tests where local filesystem is unavailable.
class InMemoryReportStore implements LocalReportStore {
  final List<EmergencyReport> _reports = [];

  InMemoryReportStore([List<EmergencyReport>? initial]) {
    if (initial != null) {
      _reports.addAll(initial);
    }
  }

  @override
  Future<List<EmergencyReport>> loadReports() async =>
      List.unmodifiable(_reports);

  @override
  Future<void> saveReports(List<EmergencyReport> reports) async {
    _reports.clear();
    _reports.addAll(reports);
  }

  @override
  Future<void> clear() async {
    _reports.clear();
  }
}

class FileReportStore implements LocalReportStore {
  final File file;

  FileReportStore(this.file);

  /// Creates a store with a default location.
  /// On Android, falls back from app files dir to system temp dir.
  /// On Web, returns an InMemoryReportStore to prevent dart:io runtime crashes.
  static LocalReportStore defaultStore({String? customPath}) {
    if (kIsWeb) {
      return InMemoryReportStore();
    }

    if (customPath != null) {
      return FileReportStore(File(customPath));
    }

    try {
      final androidDir = Directory('/data/data/com.example.mobile_app/files');
      if (androidDir.existsSync()) {
        return FileReportStore(
          File('${androidDir.path}/pending_emergency_reports.json'),
        );
      }
    } catch (_) {}

    final tempDir = Directory.systemTemp;
    return FileReportStore(
      File('${tempDir.path}/pending_emergency_reports.json'),
    );
  }

  @override
  Future<List<EmergencyReport>> loadReports() async {
    if (!await file.exists()) return [];
    final decoded = jsonDecode(await file.readAsString()) as List<dynamic>;
    return decoded
        .map((entry) => EmergencyReport.fromJson(entry as Map<String, dynamic>))
        .toList();
  }

  @override
  Future<void> saveReports(List<EmergencyReport> reports) async {
    await file.parent.create(recursive: true);
    final temporary = File('${file.path}.new');
    await temporary.writeAsString(
      jsonEncode(reports.map((report) => report.toJson()).toList()),
      flush: true,
    );
    await temporary.rename(file.path);
  }

  @override
  Future<void> clear() async {
    if (await file.exists()) await file.delete();
  }
}

import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:cryptography/cryptography.dart';
import 'package:sqflite/sqflite.dart';

import '../../core/errors/app_exception.dart';
import '../../features/settings/citizen_credential_store.dart';
import '../../models/emergency.dart';
import 'local_report_store.dart';

/// SQLite stores authenticated ciphertext. The native credential service protects
/// a distinct random key for each backend origin and citizen account.
class ProtectedReportStore implements LocalReportStore {
  ProtectedReportStore(this.db, this.key, this.account);
  final Database db;
  final SecretKey key;
  final String account;
  final cipher = AesGcm.with256bits();

  static Future<ProtectedReportStore> open(
    String directory,
    String origin,
    String userId, {
    CitizenCredentialStore? keyStore,
    DatabaseFactory? factory,
  }) async {
    final scope = '$origin/offline/$userId';
    final vault = keyStore ?? CitizenCredentialStore.platform(scope);
    if (vault == null) {
      throw const StorageException('Protected offline storage unavailable.');
    }
    final name = base64Url.encode(utf8.encode(scope)).replaceAll('=', '');
    final path = '$directory/$name.sqlite';
    var encoded = await vault.read();
    if (encoded == null) {
      if (await File(path).exists()) {
        throw const StorageException(
          'Offline key unavailable. Saved items were preserved.',
        );
      }
      final random = Random.secure();
      encoded = base64Url
          .encode(List.generate(32, (_) => random.nextInt(256)))
          .replaceAll('=', '');
      await vault.write(encoded);
    }
    final db = await (factory ?? databaseFactory).openDatabase(
      path,
      options: OpenDatabaseOptions(
        version: 2,
        onUpgrade: (db, from, to) async {
          if (from < 2) {
            await db.execute(
              'ALTER TABLE items ADD COLUMN failureStatus INTEGER',
            );
            await db.execute(
              'ALTER TABLE items ADD COLUMN failedPhoto INTEGER',
            );
          }
        },
        onCreate: (db, _) async {
          await db.execute(
            'CREATE TABLE items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, body BLOB NOT NULL, failureStatus INTEGER, failedPhoto INTEGER, tries INTEGER NOT NULL DEFAULT 0, nextAt INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT "PENDING")',
          );
          await db.execute('CREATE TABLE metadata (name TEXT PRIMARY KEY)');
        },
      ),
    );
    final store = ProtectedReportStore(
      db,
      SecretKey(base64Url.decode(base64Url.normalize(encoded))),
      scope,
    );
    final old = File('$directory/reports-$userId.json');
    if (await old.exists()) {
      await db.transaction((tx) async {
        if ((await tx.query(
          'metadata',
          where: 'name=?',
          whereArgs: ['legacy-import'],
        )).isNotEmpty) {
          return;
        }
        final reports = await FileReportStore(old).loadReports();
        final ids = <String>{};
        for (final report in reports) {
          if (!ids.add(report.clientReportId)) {
            throw const StorageException(
              'Duplicate legacy identity. Original queue preserved.',
            );
          }
          await store.put(tx, report.clientReportId, 'REPORT', report.toJson());
          final row = (await tx.query(
            'items',
            where: 'id=?',
            whereArgs: [report.clientReportId],
          )).single;
          if (jsonEncode(await store.decode(row)) !=
              jsonEncode(report.toJson())) {
            throw const StorageException(
              'Queue migration could not be verified.',
            );
          }
        }
        await tx.insert('metadata', {'name': 'legacy-import'});
      });
      await old.delete();
    }
    return store;
  }

  Future<Map<String, dynamic>> decode(Map<String, Object?> row) async {
    final blob = SecretBox.fromConcatenation(
      row['body'] as Uint8List,
      nonceLength: 12,
      macLength: 16,
    );
    final bytes = await cipher.decrypt(
      blob,
      secretKey: key,
      aad: utf8.encode('$account/${row['kind']}/${row['id']}'),
    );
    return jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
  }

  Future<void> put(
    DatabaseExecutor tx,
    String id,
    String kind,
    Map<String, dynamic> value,
  ) async {
    final encrypted = await cipher.encrypt(
      utf8.encode(jsonEncode(value)),
      secretKey: key,
      aad: utf8.encode('$account/$kind/$id'),
    );
    await tx.insert('items', {
      'id': id,
      'kind': kind,
      'body': encrypted.concatenation(),
    }, conflictAlgorithm: ConflictAlgorithm.replace);
  }

  Future<void> quota(DatabaseExecutor tx, {required bool sos}) async {
    final counts = (await tx.rawQuery(
      "SELECT COUNT(*) AS n, SUM(length(body)) AS bytes FROM items WHERE kind != 'INBOX'",
    )).single;
    if ((counts['n'] as int) > (sos ? 100 : 90) ||
        ((counts['bytes'] as int?) ?? 0) > 25 * 1024 * 1024) {
      throw const StorageException(
        'Offline queue is full. Existing submissions were preserved.',
      );
    }
  }

  @override
  Future<List<EmergencyReport>> loadReports() async {
    final rows = await db.query(
      'items',
      where: 'kind=?',
      whereArgs: ['REPORT'],
    );
    return Future.wait(
      rows.map((r) async => EmergencyReport.fromJson(await decode(r))),
    );
  }

  @override
  Future<void> saveReports(List<EmergencyReport> reports) => db.transaction((
    tx,
  ) async {
    final old = await tx.query('items', where: 'kind=?', whereArgs: ['REPORT']);
    final prior = {for (final row in old) row['id']: row};
    var newSos = true;
    final kept = <String>{};
    for (final report in reports) {
      final id = report.clientReportId;
      kept.add(id);
      final before = prior[id];
      if (before == null && !report.isQuickSos) newSos = false;
      final json = report.toJson();
      if (before == null ||
          jsonEncode(await decode(before)) != jsonEncode(json)) {
        await put(tx, id, 'REPORT', json);
      }
    }
    for (final id in prior.keys.where((id) => !kept.contains(id))) {
      final missing = EmergencyReport.fromJson(await decode(prior[id]!));
      if (missing.serverReceivedAt == null ||
          DateTime.now().difference(missing.updatedAt).inHours < 24) {
        continue;
      }
      await tx.delete(
        'items',
        where: 'id=? AND kind=?',
        whereArgs: [id, 'REPORT'],
      );
    }
    if (kept.any((id) => !prior.containsKey(id))) await quota(tx, sos: newSos);
  });
  Future<void> enqueue(String kind, Map<String, dynamic> payload) =>
      db.transaction((tx) async {
        final id = payload['clientSubmissionId'] as String;
        final old = await tx.query('items', where: 'id=?', whereArgs: [id]);
        if (old.isNotEmpty) {
          if (old.single['kind'] != kind ||
              jsonEncode(await decode(old.single)) != jsonEncode(payload)) {
            throw const StorageException(
              'Submission identity conflict. Original data retained.',
            );
          }
          return;
        }
        await put(tx, id, kind, payload);
        await quota(tx, sos: false);
      });
  Future<void> correctGround(
    Map<String, dynamic> prior,
    Map<String, dynamic> corrected,
  ) => db.transaction((tx) async {
    final id = prior['clientSubmissionId'] as String;
    final rows = await tx.query(
      'items',
      where: 'id=? AND kind=?',
      whereArgs: [id, 'GROUND'],
    );
    if (corrected['clientSubmissionId'] != id ||
        rows.isEmpty ||
        rows.single['state'] != 'REVIEW_REQUIRED' ||
        ![400, 413, 422].contains(rows.single['failureStatus']) ||
        jsonEncode(await decode(rows.single)) != jsonEncode(prior)) {
      throw const StorageException(
        'This submission changed. Refresh pending submissions.',
      );
    }
    await put(tx, id, 'GROUND', corrected);
    await quota(tx, sos: false);
  });
  Future<List<Map<String, Object?>>> actions() => db.query(
    'items',
    where: "kind IN ('GROUND','ASSISTANCE')",
    orderBy: 'rowid',
  );
  Future<void> cacheInbox(List<dynamic> items) =>
      put(db, 'inbox', 'INBOX', {'items': items.take(50).toList()});
  Future<List<dynamic>> cachedInbox() async {
    final rows = await db.query('items', where: 'id=?', whereArgs: ['inbox']);
    return rows.isEmpty ? [] : (await decode(rows.single))['items'] as List;
  }

  @override
  Future<void> clear() => db.delete('items').then((_) {});
}

import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:cryptography/cryptography.dart';
import 'package:sqflite/sqflite.dart';

import '../../core/errors/app_exception.dart';
import '../../features/settings/citizen_credential_store.dart';
import '../../models/emergency.dart';
import '../../services/relay_envelope.dart';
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

  /// A true result means local persistence only. A repeat can arrive over any
  /// transport, so match the signed origin rather than a transport address.
  Future<bool> retainVerifiedRelay(RelayEnvelope envelope, DateTime trustedTime) =>
      db.transaction((tx) async {
        if (!trustedTime.isBefore(envelope.expiresAt)) {
          throw const StorageException('Relay expired before local save.');
        }
        final id = 'relay/${envelope.messageId}';
        final old = await tx.query('items', where: 'id=?', whereArgs: [id]);
        final record = {
          'origin': envelope.originFingerprint,
          'expiresAt': envelope.expiresAt.toIso8601String(),
          'wire': base64Url.encode(envelope.bytes),
          'signatures': envelope.hops.length,
        };
        if (old.isNotEmpty) {
          final saved = await decode(old.single);
          if (old.single['kind'] != 'RELAY' || saved['origin'] != envelope.originFingerprint) {
            throw const StorageException('Relay identity conflict. Original data retained.');
          }
          final previous = saved['signatures'] as int? ?? RelayEnvelope.maxHops;
          if (envelope.hops.length < previous && old.single['state'] != 'REJECTED') {
            await put(tx, id, 'RELAY', record);
          }
          return false;
        }
        await put(tx, id, 'RELAY', record);
        await quota(tx, sos: false);
        return true;
      });
  Future<List<Map<String, dynamic>>> relayRecords() async {
    final rows = await db.query('items', where: "kind = 'RELAY' OR kind = 'RELAY_ORIGIN'",
      orderBy: 'rowid', limit: 100);
    return Future.wait(rows.map((row) async => {
      ...await decode(row),
      'rowId': row['id'],
      'relayTries': row['tries'],
      'relayNextAt': row['nextAt'],
      'relayState': row['state'],
    }));
  }

  Future<void> recordGatewayAttempt(String rowId, int tries, DateTime nextAt, {required bool terminal}) async {
    await db.update('items', {
      'tries': tries, 'nextAt': nextAt.millisecondsSinceEpoch,
      'state': terminal ? 'REJECTED' : 'RETRY_REQUIRED',
    }, where: "id=? AND kind IN ('RELAY','RELAY_ORIGIN')", whereArgs: [rowId]);
  }

  Future<Uint8List> retainOriginRelay(String id, Uint8List wire, DateTime expiresAt) =>
      db.transaction((tx) async {
        final key = 'relay-origin/$id';
        final prior = await tx.query('items', where: 'id=?', whereArgs: [key]);
        if (prior.isNotEmpty) {
          return base64Url.decode((await decode(prior.single))['wire'] as String);
        }
        await put(tx, key, 'RELAY_ORIGIN', {
          'wire': base64Url.encode(wire), 'expiresAt': expiresAt.toIso8601String(),
        });
        await quota(tx, sos: true);
        return wire;
      });

  Future<void> retainRelayReceipt(String id, List<Object?> receipt, String signature) =>
      db.transaction((tx) async {
        final key = 'relay-receipt/$id';
        final prior = await tx.query('items', where: 'id=?', whereArgs: [key]);
        if (prior.isNotEmpty) {
          final saved = await decode(prior.single);
          if (jsonEncode(saved['receipt']) != jsonEncode(receipt)) {
            throw const StorageException('Conflicting server receipt was withheld.');
          }
          return;
        }
        await put(tx, key, 'RELAY_RECEIPT', {'receipt': receipt, 'signature': signature});
        await quota(tx, sos: true);
      });

  Future<List<Map<String, dynamic>>> relayReceipts() async {
    final rows = await db.query('items', where: "kind = 'RELAY_RECEIPT'", limit: 100);
    return Future.wait(rows.map(decode));
  }

  Future<Map<String, dynamic>?> relayEnrollment() async {
    final rows = await db.query('items', where: 'id=?', whereArgs: ['relay-enrollment']);
    return rows.isEmpty ? null : decode(rows.single);
  }

  Future<void> saveRelayEnrollment(Map<String, dynamic> value) =>
      put(db, 'relay-enrollment', 'RELAY_ENROLLMENT', value);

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

  static const _caseDraftId = 'compensation-draft';
  static const _caseDraftKind = 'CASE_DRAFT';

  Future<Map<String, dynamic>?> compensationDraft() async {
    final rows = await db.query(
      'items', where: 'id=? AND kind=?',
      whereArgs: [_caseDraftId, _caseDraftKind],
    );
    return rows.isEmpty ? null : decode(rows.single);
  }

  Future<void> saveCompensationDraft(Map<String, dynamic> draft) =>
      db.transaction((tx) async {
        await put(tx, _caseDraftId, _caseDraftKind, draft);
        await quota(tx, sos: false);
      });

  Future<void> deleteCompensationDraft() async {
    await db.delete('items', where: 'id=? AND kind=?',
      whereArgs: [_caseDraftId, _caseDraftKind]);
  }

  @override
  Future<void> clear() => db.delete('items').then((_) {});
}

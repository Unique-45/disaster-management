import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:cryptography/cryptography.dart';
import 'package:mobile_app/services/relay_envelope.dart';

// Host harness for the guarded Express/MySQL integration test. Input contains
// generated test seeds and stays in the subprocess pipe.
Future<void> main() async {
  final input = jsonDecode(await stdin.transform(utf8.decoder).join()) as Map;
  final ids = (input['ids'] as List).cast<String>();
  final keys = <String, SimpleKeyPair>{};
  final public = <String, SimplePublicKey>{};
  for (var index = 0; index < ids.length; index++) {
    final seed = base64Url.decode(
      base64Url.normalize(input['seeds'][index] as String),
    );
    final key = await Ed25519().newKeyPairFromSeed(seed);
    keys[ids[index]] = key;
    public[ids[index]] = await key.extractPublicKey();
  }
  final time = DateTime.fromMillisecondsSinceEpoch(
    input['created'] as int,
    isUtc: true,
  );
  final body = input['body'] as Map;
  var wire = await RelayEnvelope.create(
    messageId: body['id'] as String,
    origin: ids.first,
    signingKey: keys[ids.first]!,
    gatewayId: 'fixture',
    gatewayKey: SimplePublicKey(
      base64Url.decode(base64Url.normalize(input['gatewayKey'] as String)),
      type: KeyPairType.x25519,
    ),
    trustedTime: time,
    minimizedSos: Uint8List.fromList(utf8.encode(jsonEncode(body))),
  );
  for (var index = 1; index < ids.length; index++) {
    final relay = await RelayEnvelope.verify(
      wire,
      peer: ids[index - 1],
      localDevice: ids[index],
      gatewayId: 'fixture',
      trustedTime: time,
      enrolledSigningKey: (id) async => public[id],
    );
    wire = await relay.forward(
      localDevice: ids[index],
      signingKey: keys[ids[index]]!,
      trustedTime: time,
    );
  }
  stdout.write(utf8.decode(wire));
}

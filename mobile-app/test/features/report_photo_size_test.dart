import 'dart:math';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as image;
import 'package:image_picker/image_picker.dart';
import 'package:mobile_app/services/photo_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('larger photos are resized and still meet the upload limit', () async {
    final random = Random(42);
    final pixels = Uint8List.fromList(
      List.generate(900 * 900 * 3, (_) => random.nextInt(256)),
    );
    final original = image.encodePng(
      image.Image.fromBytes(
        width: 900,
        height: 900,
        bytes: pixels.buffer,
        numChannels: 3,
      ),
    );
    expect(original.length, greaterThan(reportPhotoLimitBytes));

    final result = await readReportPhoto(XFile.fromData(original));
    expect(result.length, lessThanOrEqualTo(reportPhotoLimitBytes));
    expect(image.decodeJpg(result), isNotNull);
    expect(photoSizeInMb(result.length), endsWith(' MB'));
  });

  test('selection above 10 MB is rejected before decoding', () async {
    final oversized = XFile.fromData(Uint8List(photoSelectionLimitBytes + 1));
    await expectLater(readReportPhoto(oversized), throwsFormatException);
  });
}

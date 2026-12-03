import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../core/widgets/citizen_page.dart';
import '../../core/widgets/citizen_scaffold.dart';
import '../../data/remote/api_client.dart';
import '../../services/photo_service.dart';

class GroundReportPhotos extends StatefulWidget {
  const GroundReportPhotos({super.key, required this.api, required this.id});

  final ApiClient api;
  final String id;

  @override
  State<GroundReportPhotos> createState() => _GroundReportPhotosState();
}

class _GroundReportPhotosState extends State<GroundReportPhotos> {
  late Future<List<int>> _positions = _load();
  final _previews = <int, Future<Uint8List>>{};

  String get _path =>
      '/api/v1/ground-reports/${Uri.encodeComponent(widget.id)}/photos';

  Future<List<int>> _load() async {
    final result = await widget.api.get(_path);
    final data = result['data'];
    if (result['success'] != true || data is! Map || data['items'] is! List) {
      throw const FormatException('Invalid photograph list');
    }
    final items = (data['items'] as List)
        .map((item) => (item as Map)['position'] as int)
        .toList();
    if (items.length > 5 ||
        items.any((position) => position < 1 || position > 5) ||
        items.toSet().length != items.length) {
      throw const FormatException('Invalid photograph positions');
    }
    return items;
  }

  Future<Uint8List> _read(int position) async {
    final result = await widget.api.get('$_path/$position');
    final data = result['data'];
    final encoded = data is Map ? data['jpegBase64'] : null;
    if (result['success'] != true || encoded is! String || encoded.isEmpty) {
      throw const FormatException('Invalid photograph');
    }
    return base64Decode(encoded);
  }

  @override
  Widget build(BuildContext context) => CitizenScaffold(
    appBar: const CitizenAppBar(title: Text('Submitted photos')),
    body: FutureBuilder<List<int>>(
      future: _positions,
      builder: (context, snapshot) {
        final positions = snapshot.data;
        return CitizenPage(
          children: [
            if (snapshot.hasError)
              ListTile(
                title: const Text('Saved photos could not be loaded.'),
                trailing: TextButton(
                  onPressed: () => setState(() => _positions = _load()),
                  child: const Text('Retry'),
                ),
              )
            else if (positions == null)
              const LinearProgressIndicator()
            else if (positions.isEmpty)
              const ListTile(
                title: Text(
                  'No photo previews are available for this submission.',
                ),
              )
            else
              for (final position in positions)
                Card(
                  margin: EdgeInsets.zero,
                  child: FutureBuilder<Uint8List>(
                    future: _previews.putIfAbsent(
                      position,
                      () => _read(position),
                    ),
                    builder: (context, image) {
                      final bytes = image.data;
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          ListTile(
                            title: Text('Photograph $position'),
                            subtitle: bytes == null
                                ? null
                                : Text(
                                    'Saved preview · ${photoSizeInMb(bytes.length)}',
                                  ),
                            trailing: image.hasError
                                ? TextButton(
                                    onPressed: () => setState(
                                      () =>
                                          _previews[position] = _read(position),
                                    ),
                                    child: const Text('Retry'),
                                  )
                                : null,
                          ),
                          if (image.hasError)
                            const Padding(
                              padding: EdgeInsets.all(16),
                              child: Text('Photo preview is unavailable.'),
                            )
                          else if (bytes == null)
                            const LinearProgressIndicator()
                          else
                            InteractiveViewer(
                              child: Image.memory(
                                bytes,
                                height: 240,
                                fit: BoxFit.contain,
                                semanticLabel:
                                    'Saved ground report photograph $position',
                              ),
                            ),
                        ],
                      );
                    },
                  ),
                ),
          ],
        );
      },
    ),
  );
}

import 'package:flutter/foundation.dart';

import '../../../data/remote/api_client.dart';

/// The signed-in workspace's confirmed wallet balance and ledger read path.
class CitizenWallet extends ChangeNotifier {
  CitizenWallet(this._api);

  final ApiClient _api;
  Future<Map<String, dynamic>>? _refreshing;
  int? _availablePoints;
  bool _disposed = false;

  int? get availablePoints => _availablePoints;

  Future<Map<String, dynamic>> refresh() =>
      _refreshing ??= _refresh().whenComplete(() => _refreshing = null);

  Future<Map<String, dynamic>> _refresh() async {
    try {
      final page = await loadPage();
      _setBalance(page['availablePoints'] as int);
      return page;
    } catch (_) {
      _setBalance(null);
      rethrow;
    }
  }

  void _setBalance(int? points) {
    if (_disposed || _availablePoints == points) return;
    _availablePoints = points;
    notifyListeners();
  }

  Future<Map<String, dynamic>> loadPage({String? cursor}) async {
    final response = await _api.get(
      '/api/v1/community/rewards',
      queryParams: cursor == null ? null : {'cursor': cursor},
    );
    final data = response['data'];
    if (response['success'] != true ||
        data is! Map<String, dynamic> ||
        data['availablePoints'] is! int ||
        data['items'] is! List) {
      throw const FormatException('Unable to confirm the reward balance.');
    }
    return data;
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}

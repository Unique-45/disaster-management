List<Map<String, dynamic>> readPublishedAlerts(Map<String, dynamic> response) {
  final data = response['data'];
  if (response['success'] != true ||
      data is! Map<String, dynamic> ||
      data['items'] is! List) {
    throw const FormatException('Invalid disaster alert feed');
  }
  return List.unmodifiable(
    (data['items'] as List).map((row) {
      if (row is! Map<String, dynamic> ||
          !const {
            'PUBLISHED',
            'RESOLVED',
            'CANCELLED',
            'EXPIRED',
          }.contains(row['status']) ||
          !const {'DEMO', 'PLATFORM_AUTHORITY'}.contains(row['sourceKind']) ||
          !const [
            'id',
            'title',
            'description',
            'severity',
            'area',
            'source',
            'type',
          ].every((key) => row[key] is String) ||
          !const ['publishedAt', 'expiresAt'].every(
            (key) =>
                row[key] is String &&
                DateTime.tryParse(row[key] as String) != null,
          )) {
        throw const FormatException('Invalid disaster alert');
      }
      return row;
    }),
  );
}

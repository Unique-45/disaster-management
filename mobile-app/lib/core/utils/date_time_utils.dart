import 'package:intl/intl.dart';

class DateTimeUtils {
  DateTimeUtils._();

  static final DateFormat _isoUtcFormat = DateFormat(
    "yyyy-MM-dd'T'HH:mm:ss'Z'",
  );
  static final DateFormat _displayFormat = DateFormat('MMM d, yyyy • h:mm a');
  static final DateFormat _timeOnlyFormat = DateFormat('h:mm a');

  /// Formats [dateTime] to ISO 8601 UTC string with explicit 'Z' marker per README §6
  static String toIso8601Utc(DateTime dateTime) {
    return _isoUtcFormat.format(dateTime.toUtc());
  }

  /// Parses ISO 8601 string or returns null safely
  static DateTime? tryParse(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    try {
      return DateTime.parse(raw).toLocal();
    } catch (_) {
      return null;
    }
  }

  /// Formats for human readability
  static String formatForDisplay(DateTime? dateTime) {
    if (dateTime == null) return 'Unknown';
    return _displayFormat.format(dateTime.toLocal());
  }

  static String formatTimeOnly(DateTime? dateTime) {
    if (dateTime == null) return 'Unknown';
    return _timeOnlyFormat.format(dateTime.toLocal());
  }

  /// Formats a duration or relative age into friendly string like "15 minutes ago"
  static String formatRelativeAge(DateTime? dateTime) {
    if (dateTime == null) return 'Time unknown';
    final now = DateTime.now();
    final difference = now.difference(dateTime);

    if (difference.isNegative) {
      return 'Just now';
    }

    if (difference.inSeconds < 60) {
      return 'Just now';
    } else if (difference.inMinutes < 60) {
      final mins = difference.inMinutes;
      return '$mins ${mins == 1 ? 'minute' : 'minutes'} ago';
    } else if (difference.inHours < 24) {
      final hours = difference.inHours;
      return '$hours ${hours == 1 ? 'hour' : 'hours'} ago';
    } else {
      final days = difference.inDays;
      return '$days ${days == 1 ? 'day' : 'days'} ago';
    }
  }
}

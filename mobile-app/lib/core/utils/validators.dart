class Validators {
  Validators._();

  static String? requiredField(
    String? value, {
    String fieldName = 'This field',
  }) {
    if (value == null || value.trim().isEmpty) {
      return '$fieldName is required';
    }
    return null;
  }

  static String? minLength(
    String? value,
    int min, {
    String fieldName = 'Description',
  }) {
    if (value == null || value.trim().isEmpty) {
      return '$fieldName is required';
    }
    if (value.trim().length < min) {
      return '$fieldName must be at least $min characters';
    }
    return null;
  }

  static String? maxLength(
    String? value,
    int max, {
    String fieldName = 'Description',
  }) {
    if (value != null && value.length > max) {
      return '$fieldName must not exceed $max characters';
    }
    return null;
  }

  static String? coordinates(double? latitude, double? longitude) {
    if (latitude == null || longitude == null) return null;
    if (latitude < -90.0 || latitude > 90.0) {
      return 'Latitude must be between -90 and 90';
    }
    if (longitude < -180.0 || longitude > 180.0) {
      return 'Longitude must be between -180 and 180';
    }
    return null;
  }
}

class AppConstants {
  AppConstants._();

  static const String appName = 'Citizen Disaster Response';

  // Academic / Prototype Safety Notice
  static const String emergencyServicesNotice =
      'This is an academic prototype system, not a replacement for official emergency services. '
      'In a life-threatening crisis, call your local emergency helpline directly.';

  static const String volunteerSafetyNotice =
      'Volunteering assistance does not replace official emergency services. '
      'Do not enter dangerous zones without authorization.';

  // Default timeouts
  static const Duration apiTimeout = Duration(seconds: 15);
  static const Duration locationTimeout = Duration(seconds: 10);

  // Maximum photo size limit (bytes) - 2MB
  static const int maxPhotoSizeBytes = 2 * 1024 * 1024;
}

/// Centralized API endpoint paths strictly reflecting README §6 and docs/API.md
class ApiPaths {
  ApiPaths._();

  static const String prefix = '/api';

  // Emergencies
  static const String emergencies = '$prefix/emergencies';
  static String emergencyDetails(String id) => '$prefix/emergencies/$id';
  static String emergencyStatus(String id) => '$prefix/emergencies/$id/status';

  // Assistance
  static String assistanceOffers(String incidentId) =>
      '$prefix/emergencies/$incidentId/assistance-offers';

  // Alerts & Weather
  static const String weatherAlerts = '$prefix/weather-alerts';

  // Routing
  static const String routeRequest = '$prefix/routes';
}

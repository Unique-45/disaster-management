import '../../models/app_alert.dart';

abstract class AlertRepository {
  Future<List<AppAlert>> getAlerts();
}

import '../../models/emergency.dart';

abstract class EmergencyRepository {
  bool get isOnline;
  void setOnline(bool online);

  Future<EmergencyReport> createReport(EmergencyReport report);
  Future<List<EmergencyReport>> getMyReports();
  Future<List<EmergencyReport>> getNearbyIncidents({
    double? latitude,
    double? longitude,
    double radiusKm = 10.0,
  });
  Future<EmergencyReport?> getReportDetails(String id);
  Future<void> retrySyncReport(String clientReportId);
  Future<List<EmergencyReport>> syncPendingReports();
  Stream<int> get pendingSyncCountStream;
  int get currentPendingSyncCount;
}

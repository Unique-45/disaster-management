ALTER TABLE `incident_reports`
  MODIFY `latitude` DOUBLE NULL,
  MODIFY `longitude` DOUBLE NULL,
  MODIFY `locationSource` ENUM('GPS', 'USER_PIN', 'LAST_KNOWN', 'LOCATION_UNAVAILABLE') NULL,
  ADD COLUMN `locationAccuracyMeters` DOUBLE NULL;

ALTER TABLE analytics_access
  ADD COLUMN expiresAt DATETIME(3) NULL,
  ADD INDEX analytics_access_actor_idx (actorId, jurisdictionKey, accessedAt, id),
  ADD INDEX analytics_access_expiry_idx (expiresAt, id);

CREATE TABLE analytics_retention_runs (
  day DATE NOT NULL PRIMARY KEY,
  records INT NOT NULL,
  lastPurgedAt DATETIME(3) NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TRIGGER analytics_access_expiry_guard BEFORE DELETE ON analytics_access
  FOR EACH ROW
BEGIN
  IF OLD.expiresAt IS NULL OR OLD.expiresAt > UTC_TIMESTAMP(3) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Analytics audit is under retention';
  END IF;
END;

CREATE TRIGGER analytics_access_purge_receipt AFTER DELETE ON analytics_access
  FOR EACH ROW INSERT INTO analytics_retention_runs (day, records, lastPurgedAt)
    VALUES (UTC_DATE(), 1, UTC_TIMESTAMP(3))
    ON DUPLICATE KEY UPDATE records = records + 1, lastPurgedAt = UTC_TIMESTAMP(3);

DROP TRIGGER analytics_access_no_delete;

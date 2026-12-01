ALTER TABLE incident_reports ADD COLUMN jurisdictionKey VARCHAR(64) NULL, ADD INDEX incident_jurisdiction_idx (jurisdictionKey);
ALTER TABLE rescue_teams ADD COLUMN jurisdictionKey VARCHAR(64) NULL, ADD INDEX team_jurisdiction_idx (jurisdictionKey);

CREATE TABLE staff_jurisdiction_grants (
  userId VARCHAR(191) NOT NULL,
  role ENUM('ADMIN','OPERATOR') NOT NULL,
  jurisdictionKey VARCHAR(64) NOT NULL,
  permission ENUM('READ','LOCATION','REVIEW','ASSIGN','NOTIFY') NOT NULL,
  validFrom DATETIME(3) NOT NULL,
  expiresAt DATETIME(3) NOT NULL,
  revokedAt DATETIME(3) NULL,
  PRIMARY KEY (userId, role, jurisdictionKey, permission),
  INDEX staff_grant_scope_idx (jurisdictionKey, permission),
  CONSTRAINT staff_grant_user_fk FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT staff_grant_validity CHECK (expiresAt > validFrom)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE incident_location_access (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  actorId VARCHAR(191) NOT NULL,
  incidentId VARCHAR(191) NOT NULL,
  accessedAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX incident_location_actor_idx (actorId, accessedAt),
  INDEX incident_location_incident_idx (incidentId, accessedAt)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TRIGGER incident_location_access_no_update BEFORE UPDATE ON incident_location_access
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Location access history is append-only';
CREATE TRIGGER incident_location_access_no_delete BEFORE DELETE ON incident_location_access
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Location access history is append-only';

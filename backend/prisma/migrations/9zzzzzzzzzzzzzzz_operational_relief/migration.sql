CREATE TABLE operational_relief_stock (
  id CHAR(36) NOT NULL, jurisdictionKey VARCHAR(64) NOT NULL, category VARCHAR(32) NOT NULL,
  unit VARCHAR(24) NOT NULL, source VARCHAR(100) NOT NULL, policyVersion VARCHAR(64) NOT NULL, ownerId VARCHAR(191) NOT NULL,
  intakeDigest CHAR(64) NOT NULL, available INT NOT NULL,
  revision INT NOT NULL DEFAULT 1, updatedAt DATETIME(3) NOT NULL,
  PRIMARY KEY (id), INDEX operational_relief_stock_jurisdictionKey_category_idx (jurisdictionKey, category),
  CONSTRAINT relief_stock_nonnegative CHECK (available >= 0)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE operational_relief_stock_events (
  stockId CHAR(36) NOT NULL, requestId CHAR(36) NOT NULL, actorId VARCHAR(191) NOT NULL,
  delta INT NOT NULL, reason VARCHAR(96) NOT NULL, revision INT NOT NULL,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (stockId, requestId), UNIQUE INDEX operational_relief_stock_events_stockId_revision_key (stockId, revision),
  CONSTRAINT operational_relief_stock_events_stockId_fkey FOREIGN KEY (stockId)
    REFERENCES operational_relief_stock(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE operational_relief_records (
  id CHAR(36) NOT NULL, jurisdictionKey VARCHAR(64) NOT NULL, kind VARCHAR(16) NOT NULL,
  policyVersion VARCHAR(64) NOT NULL, ownerId VARCHAR(191) NOT NULL, intakeDigest CHAR(64) NOT NULL, activeNeedKey CHAR(64),
  category VARCHAR(32), unit VARCHAR(24), quantity INT, stockId CHAR(36), incidentId VARCHAR(191),
  title VARCHAR(100), dueAt DATETIME(3), status VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED',
  revision INT NOT NULL DEFAULT 1, approvedBy VARCHAR(191),
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updatedAt DATETIME(3) NOT NULL,
  PRIMARY KEY (id), UNIQUE INDEX operational_relief_records_activeNeedKey_key (activeNeedKey),
  INDEX relief_record_scope (jurisdictionKey, status, createdAt),
  INDEX operational_relief_records_ownerId_createdAt_idx (ownerId, createdAt),
  INDEX operational_relief_records_incidentId_idx (incidentId),
  CONSTRAINT operational_relief_records_stockId_fkey FOREIGN KEY (stockId)
    REFERENCES operational_relief_stock(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT operational_relief_records_incidentId_fkey FOREIGN KEY (incidentId)
    REFERENCES incident_reports(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE operational_relief_events (
  recordId CHAR(36) NOT NULL, requestId CHAR(36) NOT NULL, actorId VARCHAR(191) NOT NULL,
  action VARCHAR(24) NOT NULL, status VARCHAR(24) NOT NULL, evidence VARCHAR(96) NOT NULL,
  digest CHAR(64) NOT NULL, revision INT NOT NULL, createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (recordId, requestId), UNIQUE INDEX operational_relief_events_recordId_revision_key (recordId, revision),
  CONSTRAINT operational_relief_events_recordId_fkey FOREIGN KEY (recordId)
    REFERENCES operational_relief_records(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TRIGGER relief_event_no_update BEFORE UPDATE ON operational_relief_events
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Relief history is append-only';
CREATE TRIGGER relief_event_no_delete BEFORE DELETE ON operational_relief_events
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Relief history is append-only';
CREATE TRIGGER stock_event_no_update BEFORE UPDATE ON operational_relief_stock_events
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Stock history is append-only';
CREATE TRIGGER stock_event_no_delete BEFORE DELETE ON operational_relief_stock_events
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Stock history is append-only';

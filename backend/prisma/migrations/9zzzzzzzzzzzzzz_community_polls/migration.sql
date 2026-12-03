ALTER TABLE staff_jurisdiction_grants MODIFY permission
  ENUM('READ','LOCATION','REVIEW','ASSIGN','NOTIFY','CASE_DECIDE','CASE_PAYMENT','CASE_DISCLOSE','CASE_RETAIN','ANALYTICS','POLL_MANAGE') NOT NULL;

CREATE TABLE community_polls (
  id VARCHAR(191) NOT NULL, requestId CHAR(36) NOT NULL, createdBy VARCHAR(191) NOT NULL,
  jurisdictionKey VARCHAR(64) NOT NULL, title VARCHAR(100) NOT NULL, purpose VARCHAR(500) NOT NULL,
  options JSON NOT NULL, durationHours INT NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'DRAFT', voteKeyCheck CHAR(64),
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), closesAt DATETIME(3), closedAt DATETIME(3),
  PRIMARY KEY (id), UNIQUE INDEX community_polls_createdBy_requestId_key (createdBy, requestId),
  INDEX community_polls_jurisdictionKey_status_closesAt_idx (jurisdictionKey, status, closesAt)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE community_poll_enrollments (
  jurisdictionKey VARCHAR(64) NOT NULL, citizenId VARCHAR(191) NOT NULL,
  consentedAt DATETIME(3) NOT NULL, expiresAt DATETIME(3) NOT NULL, revokedAt DATETIME(3),
  PRIMARY KEY (jurisdictionKey, citizenId), INDEX community_poll_enrollments_citizenId_expiresAt_idx (citizenId, expiresAt)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE community_poll_votes (
  pollId VARCHAR(191) NOT NULL, voterToken CHAR(64) NOT NULL, `option` INT NOT NULL,
  PRIMARY KEY (pollId, voterToken), INDEX community_poll_votes_pollId_option_idx (pollId, `option`),
  CONSTRAINT community_poll_votes_pollId_fkey FOREIGN KEY (pollId) REFERENCES community_polls(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE community_poll_changes (
  revision INT NOT NULL AUTO_INCREMENT, pollId VARCHAR(191) NOT NULL, actorId VARCHAR(191) NOT NULL,
  action VARCHAR(12) NOT NULL, reason VARCHAR(500) NOT NULL, createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (revision), INDEX community_poll_changes_pollId_revision_idx (pollId, revision),
  CONSTRAINT community_poll_changes_pollId_fkey FOREIGN KEY (pollId) REFERENCES community_polls(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TRIGGER poll_change_no_update BEFORE UPDATE ON community_poll_changes
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Poll history is append-only';
CREATE TRIGGER poll_change_no_delete BEFORE DELETE ON community_poll_changes
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Poll history is append-only';

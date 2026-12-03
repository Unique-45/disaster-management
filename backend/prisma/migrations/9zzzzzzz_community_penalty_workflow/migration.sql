CREATE TABLE ground_penalty_policies (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, version VARCHAR(60) NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT FALSE, rules JSON NULL, effectiveAt DATETIME(3) NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO ground_penalty_policies (version, active, effectiveAt)
VALUES ('disabled-baseline', FALSE, UTC_TIMESTAMP(3));

CREATE TABLE ground_penalty_cases (
  id VARCHAR(191) NOT NULL PRIMARY KEY, reportId VARCHAR(191) NOT NULL UNIQUE, revision INT NOT NULL,
  reporterId VARCHAR(191) NOT NULL, finderId VARCHAR(191) NOT NULL, authorizerId VARCHAR(191) NOT NULL,
  policyId INT NOT NULL, points INT NOT NULL, noticeReason VARCHAR(500) NOT NULL, evidenceRef VARCHAR(191) NOT NULL,
  status VARCHAR(24) NOT NULL, acknowledgedAt DATETIME(3), appealDeadline DATETIME(3),
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX ground_penalty_cases_reporterId_createdAt_idx (reporterId, createdAt),
  CONSTRAINT ground_penalty_cases_policyId_fkey FOREIGN KEY (policyId) REFERENCES ground_penalty_policies(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE ground_penalty_events (
  id VARCHAR(191) NOT NULL PRIMARY KEY, caseId VARCHAR(191) NOT NULL, action VARCHAR(32) NOT NULL,
  actorId VARCHAR(191) NOT NULL, reason VARCHAR(500), createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX ground_penalty_events_caseId_action_key (caseId, action),
  CONSTRAINT ground_penalty_events_caseId_fkey FOREIGN KEY (caseId) REFERENCES ground_penalty_cases(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE community_rewards MODIFY kind ENUM('CREDIT','REVERSAL','GROUND_CREDIT','GROUND_REVERSAL','PENALTY_DEBIT','PENALTY_CORRECTION') NOT NULL,
  ADD COLUMN penaltyId VARCHAR(191) NULL,
  ADD CONSTRAINT community_rewards_penaltyId_fkey FOREIGN KEY (penaltyId) REFERENCES ground_penalty_cases(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE community_listings ADD COLUMN meetingPoint BLOB NULL,
  MODIFY status ENUM('OPEN','MATCHED','ACCEPTED','IN_PROGRESS','COMPLETION_SUBMITTED','FULFILLMENT_CONFIRMED','VERIFIED','CANCELLED','REJECTED','ALTERNATIVE_EVIDENCE_REVIEW','UNABLE_TO_VERIFY','DISPUTED') NOT NULL DEFAULT 'OPEN';
ALTER TABLE community_matches MODIFY status ENUM('OPEN','MATCHED','ACCEPTED','IN_PROGRESS','COMPLETION_SUBMITTED','FULFILLMENT_CONFIRMED','VERIFIED','CANCELLED','REJECTED','ALTERNATIVE_EVIDENCE_REVIEW','UNABLE_TO_VERIFY','DISPUTED') NOT NULL DEFAULT 'MATCHED';
ALTER TABLE community_match_events MODIFY status ENUM('OPEN','MATCHED','ACCEPTED','IN_PROGRESS','COMPLETION_SUBMITTED','FULFILLMENT_CONFIRMED','VERIFIED','CANCELLED','REJECTED','ALTERNATIVE_EVIDENCE_REVIEW','UNABLE_TO_VERIFY','DISPUTED') NOT NULL;

ALTER TABLE case_custody_events
  DROP CHECK custody_one_resource_parent,
  ADD COLUMN listingId VARCHAR(191) NULL,
  ADD INDEX case_custody_events_listingId_actorId_action_idx (listingId, actorId, action),
  ADD CONSTRAINT case_custody_events_listingId_fkey FOREIGN KEY (listingId)
    REFERENCES community_listings(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT custody_one_resource_parent CHECK (
    (caseId IS NOT NULL) + (missingPersonId IS NOT NULL) + (matchId IS NOT NULL) +
    (groundReportId IS NOT NULL) + (listingId IS NOT NULL) = 1
  );

DROP TRIGGER ground_ledger_source;
DROP TRIGGER ground_ledger_no_update;
DROP TRIGGER ground_ledger_no_delete;

CREATE TRIGGER reward_ledger_source BEFORE INSERT ON community_rewards FOR EACH ROW
BEGIN
  IF NEW.kind IN ('PENALTY_DEBIT','PENALTY_CORRECTION') THEN
    IF NEW.matchId IS NOT NULL OR NEW.groundReportId IS NULL OR NEW.reviewRevision IS NULL
       OR NEW.penaltyId IS NULL OR NEW.policyChangeId IS NOT NULL
       OR (NEW.kind='PENALTY_DEBIT' AND (NEW.points>=0 OR NEW.originalId IS NOT NULL))
       OR (NEW.kind='PENALTY_CORRECTION' AND (NEW.points<=0 OR NEW.originalId IS NULL))
       OR NOT EXISTS (
         SELECT 1 FROM ground_penalty_cases p JOIN ground_penalty_policies r ON r.id=p.policyId
         WHERE p.id=NEW.penaltyId AND p.reportId=NEW.groundReportId AND p.revision=NEW.reviewRevision
           AND p.reporterId=NEW.userId AND r.version=NEW.policy AND p.points=ABS(NEW.points)
       )
    THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid penalty ledger source'; END IF;
  ELSEIF NEW.kind IN ('GROUND_CREDIT','GROUND_REVERSAL') THEN
    IF NEW.penaltyId IS NOT NULL OR NEW.matchId IS NOT NULL OR NEW.groundReportId IS NULL OR NEW.reviewRevision IS NULL
       OR NEW.policyChangeId IS NULL OR NEW.policyEffectiveAt IS NULL
       OR (NEW.kind='GROUND_CREDIT' AND (NEW.originalId IS NOT NULL OR NEW.points<>5))
       OR (NEW.kind='GROUND_REVERSAL' AND (NEW.originalId IS NULL OR NEW.points<>-5))
    THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid ground reward source or amount'; END IF;
  ELSEIF NEW.penaltyId IS NOT NULL OR NEW.matchId IS NULL OR NEW.groundReportId IS NOT NULL
       OR (NEW.kind='CREDIT' AND (NEW.originalId IS NOT NULL OR NEW.points<=0))
       OR (NEW.kind='REVERSAL' AND (NEW.originalId IS NULL OR NEW.points>=0)) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid assistance reward source';
  END IF;
END;
CREATE TRIGGER reward_ledger_no_update BEFORE UPDATE ON community_rewards
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Append an authorized wallet correction';
CREATE TRIGGER reward_ledger_no_delete BEFORE DELETE ON community_rewards
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Preserve wallet transactions';
CREATE TRIGGER penalty_policy_no_update BEFORE UPDATE ON ground_penalty_policies
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Append a penalty policy decision';
CREATE TRIGGER penalty_policy_no_delete BEFORE DELETE ON ground_penalty_policies
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Preserve penalty policy history';
CREATE TRIGGER penalty_event_no_update BEFORE UPDATE ON ground_penalty_events
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Append a penalty event';
CREATE TRIGGER penalty_event_no_delete BEFORE DELETE ON ground_penalty_events
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Preserve penalty events';

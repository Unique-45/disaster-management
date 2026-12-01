CREATE TABLE ground_reward_policy_changes (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  state VARCHAR(12) NOT NULL,
  version VARCHAR(60) NOT NULL,
  authority VARCHAR(191) NOT NULL,
  approvalRef VARCHAR(191), termsRef VARCHAR(191), reconciliationRef VARCHAR(191), appealRef VARCHAR(191),
  effectiveAt DATETIME(3) NOT NULL, recordedAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT ground_policy_state CHECK (state='DISABLED' OR
    (state='ACTIVE' AND approvalRef IS NOT NULL AND termsRef IS NOT NULL AND reconciliationRef IS NOT NULL AND appealRef IS NOT NULL))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO ground_reward_policy_changes (state,version,authority,effectiveAt)
VALUES ('DISABLED','ground-v1','SRS 1.4 OD-12 pending owner activation',UTC_TIMESTAMP(3));

ALTER TABLE ground_report_reviews ADD COLUMN rewardEvidence VARCHAR(20) NULL;
ALTER TABLE community_rewards
  MODIFY matchId VARCHAR(191) NULL,
  MODIFY kind ENUM('CREDIT','REVERSAL','GROUND_CREDIT','GROUND_REVERSAL') NOT NULL,
  ADD COLUMN groundReportId VARCHAR(191) NULL, ADD COLUMN reviewRevision INT NULL,
  ADD COLUMN originalId VARCHAR(191) NULL, ADD COLUMN policyChangeId INT NULL,
  ADD COLUMN policyEffectiveAt DATETIME(3) NULL,
  ADD UNIQUE INDEX community_rewards_groundReportId_kind_key (groundReportId,kind),
  ADD UNIQUE INDEX community_rewards_originalId_key (originalId),
  ADD CONSTRAINT community_rewards_ground_review_fkey FOREIGN KEY (groundReportId,reviewRevision)
    REFERENCES ground_report_reviews(reportId,revision) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT community_rewards_originalId_fkey FOREIGN KEY (originalId) REFERENCES community_rewards(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT community_rewards_policyChangeId_fkey FOREIGN KEY (policyChangeId) REFERENCES ground_reward_policy_changes(id) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Policy transitions are deployment-controlled append operations. An ordinary
-- application account needs SELECT only on this register.
CREATE TRIGGER ground_policy_no_update BEFORE UPDATE ON ground_reward_policy_changes
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Append a new ground reward policy decision';
CREATE TRIGGER ground_policy_no_delete BEFORE DELETE ON ground_reward_policy_changes
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Preserve ground reward policy history';

CREATE TRIGGER ground_ledger_source BEFORE INSERT ON community_rewards FOR EACH ROW
BEGIN
  IF NEW.kind IN ('GROUND_CREDIT','GROUND_REVERSAL') THEN
    IF NEW.matchId IS NOT NULL OR NEW.groundReportId IS NULL OR NEW.reviewRevision IS NULL
       OR NEW.policyChangeId IS NULL OR NEW.policyEffectiveAt IS NULL
       OR (NEW.kind='GROUND_CREDIT' AND (NEW.originalId IS NOT NULL OR NEW.points<>5))
       OR (NEW.kind='GROUND_REVERSAL' AND (NEW.originalId IS NULL OR NEW.points<>-5))
    THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid ground reward source or amount'; END IF;
  ELSEIF NEW.matchId IS NULL OR NEW.groundReportId IS NOT NULL OR NEW.originalId IS NOT NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid assistance reward source';
  END IF;
END;
CREATE TRIGGER ground_ledger_no_update BEFORE UPDATE ON community_rewards FOR EACH ROW
BEGIN
  IF OLD.groundReportId IS NOT NULL OR NEW.groundReportId IS NOT NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Append a ground reward correction';
  END IF;
END;
CREATE TRIGGER ground_ledger_no_delete BEFORE DELETE ON community_rewards FOR EACH ROW
BEGIN
  IF OLD.groundReportId IS NOT NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Preserve original ground reward';
  END IF;
END;

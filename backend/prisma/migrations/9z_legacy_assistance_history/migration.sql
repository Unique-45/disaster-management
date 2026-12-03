CREATE TABLE `assistance_offer_events` (
  `id` VARCHAR(191) NOT NULL,
  `sequence` INTEGER NOT NULL AUTO_INCREMENT,
  `offerId` VARCHAR(191) NOT NULL,
  `actorId` VARCHAR(191) NOT NULL,
  `actorRole` ENUM('CITIZEN','RESPONDER','OPERATOR','ADMIN') NOT NULL,
  `status` ENUM('OFFERED','ACCEPTED','DECLINED','CANCELLED','IN_PROGRESS','COMPLETED','EXPIRED') NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `assistance_offer_events_sequence_key` (`sequence`),
  UNIQUE INDEX `assistance_offer_events_offerId_status_key` (`offerId`, `status`),
  CONSTRAINT `assistance_offer_events_offerId_fkey`
    FOREIGN KEY (`offerId`) REFERENCES `assistance_offers`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP TRIGGER ground_ledger_source;
CREATE TRIGGER ground_ledger_source BEFORE INSERT ON community_rewards FOR EACH ROW
BEGIN
  IF NEW.kind IN ('GROUND_CREDIT','GROUND_REVERSAL') THEN
    IF NEW.matchId IS NOT NULL OR NEW.groundReportId IS NULL OR NEW.reviewRevision IS NULL
       OR NEW.policyChangeId IS NULL OR NEW.policyEffectiveAt IS NULL
       OR (NEW.kind='GROUND_CREDIT' AND (NEW.originalId IS NOT NULL OR NEW.points<>5))
       OR (NEW.kind='GROUND_REVERSAL' AND (NEW.originalId IS NULL OR NEW.points<>-5))
    THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid ground reward source or amount'; END IF;
  ELSE
    IF NEW.matchId IS NULL OR NEW.groundReportId IS NOT NULL OR NEW.reviewRevision IS NOT NULL
       OR NEW.policyChangeId IS NOT NULL OR NEW.policyEffectiveAt IS NOT NULL
       OR (NEW.kind='CREDIT' AND (NEW.originalId IS NOT NULL OR NEW.points<=0))
       OR (NEW.kind='REVERSAL' AND NOT EXISTS (
         SELECT 1 FROM community_rewards original
         WHERE original.id=NEW.originalId AND original.kind='CREDIT'
           AND original.matchId=NEW.matchId AND original.userId=NEW.userId
           AND original.reviewerId<>NEW.reviewerId AND original.userId<>NEW.reviewerId
           AND original.points=-NEW.points
       ))
    THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid assistance reward source or correction'; END IF;
  END IF;
END;

CREATE TRIGGER assistance_ledger_no_update BEFORE UPDATE ON community_rewards FOR EACH ROW
BEGIN
  IF OLD.matchId IS NOT NULL OR NEW.matchId IS NOT NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Append an assistance reward correction';
  END IF;
END;
CREATE TRIGGER assistance_ledger_no_delete BEFORE DELETE ON community_rewards FOR EACH ROW
BEGIN
  IF OLD.matchId IS NOT NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Preserve original assistance reward';
  END IF;
END;

CREATE TRIGGER assistance_offer_history_no_update BEFORE UPDATE ON assistance_offer_events
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Preserve assistance offer history';
CREATE TRIGGER assistance_offer_history_no_delete BEFORE DELETE ON assistance_offer_events
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Preserve assistance offer history';

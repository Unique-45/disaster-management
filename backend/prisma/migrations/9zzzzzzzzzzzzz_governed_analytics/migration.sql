ALTER TABLE `staff_jurisdiction_grants` MODIFY `permission`
  ENUM('READ','LOCATION','REVIEW','ASSIGN','NOTIFY','CASE_DECIDE','CASE_PAYMENT','CASE_DISCLOSE','CASE_RETAIN','ANALYTICS') NOT NULL;

CREATE TABLE `analytics_access` (
  `id` VARCHAR(191) NOT NULL,
  `actorId` VARCHAR(191) NOT NULL,
  `jurisdictionKey` VARCHAR(64) NOT NULL,
  `action` VARCHAR(8) NOT NULL,
  `policyVersion` VARCHAR(64) NOT NULL,
  `periodStart` DATETIME(3) NOT NULL,
  `accessedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `analytics_access_scope_idx` (`jurisdictionKey`, `accessedAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TRIGGER analytics_access_no_update BEFORE UPDATE ON analytics_access
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Analytics audit is append-only';
CREATE TRIGGER analytics_access_no_delete BEFORE DELETE ON analytics_access
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Analytics audit is append-only';

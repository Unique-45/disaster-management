ALTER TABLE `auth_sessions` ADD COLUMN `mfaVerifiedAt` DATETIME(3) NULL;

CREATE TABLE `privileged_access` (
  `userId` VARCHAR(191) NOT NULL,
  `jurisdictionKey` VARCHAR(64) NULL,
  `validUntil` DATETIME(3) NOT NULL,
  `invitationDigest` CHAR(64) NULL,
  `invitationExpires` DATETIME(3) NULL,
  `factor` VARBINARY(64) NULL,
  `lastStep` BIGINT NULL,
  `suspendedAt` DATETIME(3) NULL,
  PRIMARY KEY (`userId`),
  UNIQUE INDEX `privileged_access_invitationDigest_key` (`invitationDigest`),
  INDEX `privileged_access_jurisdictionKey_validUntil_idx` (`jurisdictionKey`, `validUntil`),
  CONSTRAINT `privileged_access_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `privileged_access_events` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `actor` VARCHAR(128) NOT NULL,
  `action` VARCHAR(32) NOT NULL,
  `occurredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `privileged_access_events_userId_occurredAt_idx` (`userId`, `occurredAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TRIGGER privileged_event_no_update BEFORE UPDATE ON privileged_access_events
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Preserve privileged access events';
CREATE TRIGGER privileged_event_no_delete BEFORE DELETE ON privileged_access_events
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Preserve privileged access events';

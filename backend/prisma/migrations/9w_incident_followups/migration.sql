CREATE TABLE `incident_followups` (
  `incidentId` VARCHAR(191) NOT NULL,
  `submissionId` VARCHAR(36) NOT NULL,
  `authorId` VARCHAR(191) NOT NULL,
  `message` VARCHAR(1000) NOT NULL,
  `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`incidentId`, `submissionId`),
  INDEX `incident_followups_authorId_idx` (`authorId`),
  CONSTRAINT `incident_followups_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `incident_followups_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

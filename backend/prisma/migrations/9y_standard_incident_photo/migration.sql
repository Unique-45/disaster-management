CREATE TABLE `incident_photos` (
  `incidentId` VARCHAR(191) NOT NULL,
  `sourceSha256` CHAR(64) NOT NULL,
  `derivativeSha256` CHAR(64) NOT NULL,
  `sealedJpeg` LONGBLOB NOT NULL,
  `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`incidentId`),
  CONSTRAINT `incident_photos_incidentId_fkey`
    FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

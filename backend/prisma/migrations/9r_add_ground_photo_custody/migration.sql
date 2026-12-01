ALTER TABLE `ground_reports`
  MODIFY `observedAt` DATETIME(3) NULL,
  ADD COLUMN `submittedPhotoCount` INTEGER NULL,
  ADD COLUMN `responseToId` VARCHAR(191) NULL,
  ADD COLUMN `responseToRevision` INTEGER NULL,
  ADD UNIQUE INDEX `ground_reports_responseToId_responseToRevision_key` (`responseToId`, `responseToRevision`),
  ADD CONSTRAINT `ground_reports_responseToId_fkey` FOREIGN KEY (`responseToId`) REFERENCES `ground_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE `ground_report_photos` (
  `reportId` VARCHAR(191) NOT NULL,
  `position` INTEGER NOT NULL,
  `sourceFormat` VARCHAR(4) NOT NULL,
  `sourceBytes` INTEGER NOT NULL,
  `sourceWidth` INTEGER NOT NULL,
  `sourceHeight` INTEGER NOT NULL,
  `sourceSha256` CHAR(64) NOT NULL,
  `derivativeSha256` CHAR(64) NOT NULL,
  `sealedJpeg` MEDIUMBLOB NOT NULL,
  PRIMARY KEY (`reportId`, `position`),
  CONSTRAINT `ground_report_photos_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `ground_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ground_report_reviews` ADD COLUMN `useful` BOOLEAN NULL;

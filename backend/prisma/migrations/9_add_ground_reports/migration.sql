-- CreateTable
CREATE TABLE `ground_reports` (
    `id` VARCHAR(191) NOT NULL,
    `reporterId` VARCHAR(191) NOT NULL,
    `clientSubmissionId` VARCHAR(191) NOT NULL,
    `submissionDigest` CHAR(64) NOT NULL,
    `type` ENUM('FLOOD', 'FIRE', 'EARTHQUAKE', 'LANDSLIDE', 'ROAD_BLOCKAGE', 'MEDICAL', 'OTHER') NOT NULL,
    `description` TEXT NOT NULL,
    `observedAt` DATETIME(3) NOT NULL,
    `latitude` DOUBLE NULL,
    `longitude` DOUBLE NULL,
    `locationAccuracyM` DOUBLE NULL,
    `locationCapturedAt` DATETIME(3) NULL,
    `imageJpeg` MEDIUMBLOB NULL,
    `assessment` JSON NULL,
    `assessmentAt` DATETIME(3) NULL,
    `status` ENUM('RECEIVED', 'VERIFIED', 'REJECTED') NOT NULL DEFAULT 'RECEIVED',
    `revision` INTEGER NOT NULL DEFAULT 1,
    `incidentId` VARCHAR(191) NULL,
    `relatedId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ground_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `ground_reports_incidentId_status_idx`(`incidentId`, `status`),
    INDEX `ground_reports_relatedId_idx`(`relatedId`),
    UNIQUE INDEX `ground_reports_reporterId_clientSubmissionId_key`(`reporterId`, `clientSubmissionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ground_report_reviews` (
    `reportId` VARCHAR(191) NOT NULL,
    `revision` INTEGER NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `status` ENUM('RECEIVED', 'VERIFIED', 'REJECTED') NOT NULL,
    `notes` TEXT NOT NULL,
    `incidentId` VARCHAR(191) NULL,
    `relatedId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ground_report_reviews_actorId_idx`(`actorId`),
    PRIMARY KEY (`reportId`, `revision`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ground_reports` ADD CONSTRAINT `ground_reports_reporterId_fkey` FOREIGN KEY (`reporterId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ground_reports` ADD CONSTRAINT `ground_reports_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ground_reports` ADD CONSTRAINT `ground_reports_relatedId_fkey` FOREIGN KEY (`relatedId`) REFERENCES `ground_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ground_report_reviews` ADD CONSTRAINT `ground_report_reviews_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `ground_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ground_report_reviews` ADD CONSTRAINT `ground_report_reviews_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


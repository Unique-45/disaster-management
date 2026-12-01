-- AlterTable
ALTER TABLE `ground_reports` ADD COLUMN `assessmentAttempts` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `assessmentFailedAt` DATETIME(3) NULL,
    ADD COLUMN `assessmentLeaseUntil` DATETIME(3) NULL,
    ADD COLUMN `assessmentRetryAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `emergency_triage` (
    `incidentId` VARCHAR(191) NOT NULL,
    `priority` ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'UNKNOWN') NOT NULL DEFAULT 'HIGH',
    `engineVersion` VARCHAR(32) NOT NULL,
    `factors` JSON NULL,
    `queuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `assessedAt` DATETIME(3) NULL,

    INDEX `emergency_triage_assessedAt_queuedAt_idx`(`assessedAt`, `queuedAt`),
    PRIMARY KEY (`incidentId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ground_reports_assessment_queue_idx` ON `ground_reports`(`assessmentAt`, `assessmentRetryAt`, `createdAt`);

-- AddForeignKey
ALTER TABLE `emergency_triage` ADD CONSTRAINT `emergency_triage_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- Preserve existing values and add an explicit further-evidence decision.
ALTER TABLE `ground_reports` MODIFY `status` ENUM('RECEIVED', 'VERIFIED', 'REJECTED', 'NEEDS_MORE_INFORMATION') NOT NULL DEFAULT 'RECEIVED';
ALTER TABLE `ground_report_reviews` MODIFY `status` ENUM('RECEIVED', 'VERIFIED', 'REJECTED', 'NEEDS_MORE_INFORMATION') NOT NULL;

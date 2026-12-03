-- AlterTable
ALTER TABLE `case_documents` ADD COLUMN `operationalCaseId` VARCHAR(191) NULL,
    ADD COLUMN `sightingId` VARCHAR(191) NULL,
    MODIFY `caseId` VARCHAR(191) NULL,
    MODIFY `envelope` MEDIUMBLOB NOT NULL;

-- AlterTable
ALTER TABLE `case_custody_events` ADD COLUMN `operationalCaseId` VARCHAR(191) NULL,
    ADD COLUMN `operationalSightingId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `staff_jurisdiction_grants` MODIFY `permission` ENUM('READ', 'LOCATION', 'REVIEW', 'ASSIGN', 'NOTIFY', 'CASE_DECIDE', 'CASE_PAYMENT', 'CASE_DISCLOSE', 'CASE_RETAIN') NOT NULL;

-- CreateTable
CREATE TABLE `operational_cases` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(40) NOT NULL,
    `requestId` CHAR(36) NOT NULL,
    `kind` VARCHAR(16) NOT NULL,
    `ownerId` VARCHAR(191) NOT NULL,
    `reviewerId` VARCHAR(191) NULL,
    `teamId` VARCHAR(191) NULL,
    `jurisdictionKey` VARCHAR(64) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `category` VARCHAR(32) NULL,
    `duplicateKey` CHAR(64) NULL,
    `requestDigest` CHAR(64) NOT NULL,
    `details` MEDIUMBLOB NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `verificationId` VARCHAR(191) NULL,
    `authorityId` VARCHAR(191) NULL,
    `guardianVerified` BOOLEAN NOT NULL DEFAULT false,
    `approvedMinor` INTEGER NULL,
    `authorizedClaimKey` CHAR(64) NULL,
    `disbursementKey` CHAR(64) NULL,
    `currency` CHAR(3) NOT NULL,
    `policyVersion` VARCHAR(64) NOT NULL,
    `closedAt` DATETIME(3) NULL,
    `purgedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `operational_cases_reference_key`(`reference`),
    UNIQUE INDEX `operational_cases_authorizedClaimKey_key`(`authorizedClaimKey`),
    UNIQUE INDEX `operational_cases_disbursementKey_key`(`disbursementKey`),
    INDEX `operational_case_queue_idx`(`jurisdictionKey`, `kind`, `status`, `createdAt`),
    INDEX `operational_case_duplicate_idx`(`jurisdictionKey`, `kind`, `duplicateKey`),
    INDEX `operational_cases_closedAt_purgedAt_idx`(`closedAt`, `purgedAt`),
    UNIQUE INDEX `operational_cases_ownerId_requestId_key`(`ownerId`, `requestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `operational_case_changes` (
    `caseId` VARCHAR(191) NOT NULL,
    `revision` INTEGER NOT NULL,
    `requestId` CHAR(36) NOT NULL,
    `digest` CHAR(64) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(32) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `policyVersion` VARCHAR(64) NOT NULL,
    `payload` MEDIUMBLOB NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `operational_case_changes_caseId_requestId_key`(`caseId`, `requestId`),
    PRIMARY KEY (`caseId`, `revision`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `operational_sightings` (
    `id` VARCHAR(191) NOT NULL,
    `caseId` VARCHAR(191) NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `digest` CHAR(64) NULL,
    `jurisdictionKey` VARCHAR(64) NOT NULL,
    `details` MEDIUMBLOB NULL,
    `pendingPhoto` MEDIUMBLOB NULL,
    `reviewerId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `operational_sightings_caseId_status_idx`(`caseId`, `status`),
    UNIQUE INDEX `operational_sighting_duplicate_idx`(`jurisdictionKey`, `authorId`, `digest`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `operational_case_document_version` ON `case_documents`(`operationalCaseId`, `category`, `version`);

-- CreateIndex
CREATE INDEX `case_custody_events_operationalCaseId_createdAt_idx` ON `case_custody_events`(`operationalCaseId`, `createdAt`);

-- AddForeignKey
ALTER TABLE `case_documents` ADD CONSTRAINT `case_documents_operationalCaseId_fkey` FOREIGN KEY (`operationalCaseId`) REFERENCES `operational_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_documents` ADD CONSTRAINT `case_documents_sightingId_fkey` FOREIGN KEY (`sightingId`) REFERENCES `operational_sightings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_custody_events` ADD CONSTRAINT `case_custody_events_operationalCaseId_fkey` FOREIGN KEY (`operationalCaseId`) REFERENCES `operational_cases`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `case_custody_events` ADD CONSTRAINT `case_custody_events_operationalSightingId_fkey` FOREIGN KEY (`operationalSightingId`) REFERENCES `operational_sightings`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `operational_cases` ADD CONSTRAINT `operational_cases_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_cases` ADD CONSTRAINT `operational_cases_reviewerId_fkey` FOREIGN KEY (`reviewerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_cases` ADD CONSTRAINT `operational_cases_teamId_fkey` FOREIGN KEY (`teamId`) REFERENCES `rescue_teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_case_changes` ADD CONSTRAINT `operational_case_changes_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `operational_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_case_changes` ADD CONSTRAINT `operational_case_changes_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_sightings` ADD CONSTRAINT `operational_sightings_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `operational_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_sightings` ADD CONSTRAINT `operational_sightings_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- Preserve the shared custody audit invariant for operational cases and unlinked sightings.
ALTER TABLE `case_custody_events`
  DROP CHECK `custody_one_resource_parent`,
  ADD CONSTRAINT `custody_one_resource_parent` CHECK (
    (caseId IS NOT NULL) + (missingPersonId IS NOT NULL) + (matchId IS NOT NULL) +
    (groundReportId IS NOT NULL) + (listingId IS NOT NULL) + (operationalCaseId IS NOT NULL) +
    (operationalSightingId IS NOT NULL) = 1
  );

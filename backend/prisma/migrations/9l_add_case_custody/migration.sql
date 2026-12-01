-- CreateTable
CREATE TABLE `case_delegations` (
    `id` VARCHAR(191) NOT NULL,
    `caseId` VARCHAR(191) NOT NULL,
    `duty` VARCHAR(16) NOT NULL,
    `subjectId` VARCHAR(191) NOT NULL,
    `grantorId` VARCHAR(191) NOT NULL,
    `stockId` VARCHAR(191) NULL,
    `purpose` VARCHAR(80) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,

    INDEX `case_delegations_caseId_duty_idx`(`caseId`, `duty`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `case_documents` (
    `id` VARCHAR(191) NOT NULL,
    `caseId` VARCHAR(191) NOT NULL,
    `uploaderId` VARCHAR(191) NOT NULL,
    `category` VARCHAR(20) NOT NULL,
    `version` INTEGER NOT NULL,
    `digest` CHAR(64) NOT NULL,
    `envelope` BLOB NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `case_documents_caseId_category_version_key`(`caseId`, `category`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `case_custody_events` (
    `id` VARCHAR(191) NOT NULL,
    `caseId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(32) NOT NULL,
    `resourceId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `case_custody_events_caseId_createdAt_idx`(`caseId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `case_delegations` ADD CONSTRAINT `case_delegations_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `relief_exercise_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_delegations` ADD CONSTRAINT `case_delegations_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_delegations` ADD CONSTRAINT `case_delegations_grantorId_fkey` FOREIGN KEY (`grantorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_delegations` ADD CONSTRAINT `case_delegations_stockId_fkey` FOREIGN KEY (`stockId`) REFERENCES `relief_exercise_stock`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_documents` ADD CONSTRAINT `case_documents_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `relief_exercise_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_documents` ADD CONSTRAINT `case_documents_uploaderId_fkey` FOREIGN KEY (`uploaderId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_custody_events` ADD CONSTRAINT `case_custody_events_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `relief_exercise_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `case_custody_events` ADD CONSTRAINT `case_custody_events_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


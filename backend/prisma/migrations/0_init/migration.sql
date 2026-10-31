-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(191) NOT NULL,
    `displayName` VARCHAR(191) NULL,
    `role` ENUM('CITIZEN', 'RESPONDER', 'OPERATOR', 'ADMIN') NOT NULL DEFAULT 'CITIZEN',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `incident_reports` (
    `id` VARCHAR(191) NOT NULL,
    `clientSubmissionId` VARCHAR(191) NOT NULL,
    `reporterId` VARCHAR(191) NULL,
    `incidentType` ENUM('FLOOD', 'FIRE', 'EARTHQUAKE', 'LANDSLIDE', 'ROAD_BLOCKAGE', 'MEDICAL', 'OTHER') NOT NULL,
    `description` TEXT NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `severity` ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
    `createdAt` DATETIME(3) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `locationCapturedAt` DATETIME(3) NULL,
    `locationSource` ENUM('GPS', 'USER_PIN', 'LAST_KNOWN') NULL,
    `photoReference` VARCHAR(191) NULL,
    `status` ENUM('RECEIVED', 'UNDER_REVIEW', 'VERIFIED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED', 'DUPLICATE') NOT NULL DEFAULT 'RECEIVED',
    `verificationStatus` ENUM('UNVERIFIED', 'VERIFIED', 'REJECTED', 'NEEDS_MORE_INFORMATION', 'UNKNOWN') NOT NULL DEFAULT 'UNVERIFIED',
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `incident_reports_clientSubmissionId_key`(`clientSubmissionId`),
    INDEX `incident_reports_status_idx`(`status`),
    INDEX `incident_reports_incidentType_idx`(`incidentType`),
    INDEX `incident_reports_severity_idx`(`severity`),
    INDEX `incident_reports_createdAt_idx`(`createdAt`),
    INDEX `incident_reports_latitude_longitude_idx`(`latitude`, `longitude`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `incident_status_history` (
    `id` VARCHAR(191) NOT NULL,
    `incidentId` VARCHAR(191) NOT NULL,
    `previousStatus` ENUM('RECEIVED', 'UNDER_REVIEW', 'VERIFIED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED', 'DUPLICATE') NULL,
    `newStatus` ENUM('RECEIVED', 'UNDER_REVIEW', 'VERIFIED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED', 'DUPLICATE') NOT NULL,
    `changedByUserId` VARCHAR(191) NULL,
    `reason` TEXT NULL,
    `requestId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `incident_status_history_incidentId_idx`(`incidentId`),
    INDEX `incident_status_history_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `road_closures` (
    `id` VARCHAR(191) NOT NULL,
    `reportedByUserId` VARCHAR(191) NULL,
    `description` TEXT NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `source` VARCHAR(191) NOT NULL,
    `reportedAt` DATETIME(3) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NULL,
    `verificationStatus` ENUM('UNVERIFIED', 'VERIFIED', 'REJECTED', 'NEEDS_MORE_INFORMATION', 'UNKNOWN') NOT NULL DEFAULT 'UNVERIFIED',
    `status` ENUM('ACTIVE', 'CLEARED', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `road_closures_status_idx`(`status`),
    INDEX `road_closures_verificationStatus_idx`(`verificationStatus`),
    INDEX `road_closures_latitude_longitude_idx`(`latitude`, `longitude`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `assistance_offers` (
    `id` VARCHAR(191) NOT NULL,
    `incidentId` VARCHAR(191) NOT NULL,
    `offeredByUserId` VARCHAR(191) NOT NULL,
    `assistanceType` ENUM('FIRST_AID', 'TRANSPORT', 'FOOD_WATER', 'SHELTER', 'PHYSICAL_LABOR', 'EQUIPMENT', 'OTHER') NOT NULL,
    `message` TEXT NULL,
    `status` ENUM('OFFERED', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'IN_PROGRESS', 'COMPLETED', 'EXPIRED') NOT NULL DEFAULT 'OFFERED',
    `expiresAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `assistance_offers_incidentId_idx`(`incidentId`),
    INDEX `assistance_offers_offeredByUserId_idx`(`offeredByUserId`),
    INDEX `assistance_offers_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rescue_teams` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `teamType` ENUM('MEDICAL', 'EVACUATION', 'FIRE_RESCUE', 'GENERAL_RELIEF', 'LOGISTICS') NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `rescue_teams_name_key`(`name`),
    INDEX `rescue_teams_teamType_idx`(`teamType`),
    INDEX `rescue_teams_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rescue_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `incidentId` VARCHAR(191) NOT NULL,
    `rescueTeamId` VARCHAR(191) NOT NULL,
    `status` ENUM('UNASSIGNED', 'ASSIGNED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE', 'COMPLETED', 'CANCELLED', 'UNABLE_TO_RESPOND') NOT NULL DEFAULT 'ASSIGNED',
    `assignedByUserId` VARCHAR(191) NULL,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `completedAt` DATETIME(3) NULL,
    `notes` TEXT NULL,

    INDEX `rescue_assignments_incidentId_idx`(`incidentId`),
    INDEX `rescue_assignments_rescueTeamId_idx`(`rescueTeamId`),
    INDEX `rescue_assignments_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `weather_alerts` (
    `id` VARCHAR(191) NOT NULL,
    `source` VARCHAR(191) NOT NULL,
    `sourceAlertId` VARCHAR(191) NOT NULL,
    `alertType` VARCHAR(191) NOT NULL,
    `severity` VARCHAR(191) NOT NULL,
    `issuedAt` DATETIME(3) NOT NULL,
    `validFrom` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `coverage` TEXT NULL,
    `sourceReference` VARCHAR(191) NULL,
    `retrievedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `status` ENUM('ACTIVE', 'UPCOMING', 'EXPIRED', 'STALE', 'UNKNOWN') NOT NULL DEFAULT 'ACTIVE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `weather_alerts_status_idx`(`status`),
    INDEX `weather_alerts_issuedAt_idx`(`issuedAt`),
    INDEX `weather_alerts_expiresAt_idx`(`expiresAt`),
    UNIQUE INDEX `weather_alerts_source_sourceAlertId_key`(`source`, `sourceAlertId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `incident_reports` ADD CONSTRAINT `incident_reports_reporterId_fkey` FOREIGN KEY (`reporterId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `incident_status_history` ADD CONSTRAINT `incident_status_history_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `incident_status_history` ADD CONSTRAINT `incident_status_history_changedByUserId_fkey` FOREIGN KEY (`changedByUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `road_closures` ADD CONSTRAINT `road_closures_reportedByUserId_fkey` FOREIGN KEY (`reportedByUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assistance_offers` ADD CONSTRAINT `assistance_offers_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assistance_offers` ADD CONSTRAINT `assistance_offers_offeredByUserId_fkey` FOREIGN KEY (`offeredByUserId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rescue_assignments` ADD CONSTRAINT `rescue_assignments_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rescue_assignments` ADD CONSTRAINT `rescue_assignments_rescueTeamId_fkey` FOREIGN KEY (`rescueTeamId`) REFERENCES `rescue_teams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rescue_assignments` ADD CONSTRAINT `rescue_assignments_assignedByUserId_fkey` FOREIGN KEY (`assignedByUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

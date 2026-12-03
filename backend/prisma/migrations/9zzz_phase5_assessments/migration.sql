CREATE TABLE `area_intelligence_assessments` (
    `id` VARCHAR(191) NOT NULL, `incidentId` VARCHAR(191) NOT NULL,
    `requestKey` VARCHAR(191) NOT NULL, `actorId` VARCHAR(191) NOT NULL,
    `mode` VARCHAR(32) NOT NULL, `state` VARCHAR(24) NOT NULL,
    `evidence` JSON NOT NULL, `leaseUntil` DATETIME(3) NULL, `leaseToken` CHAR(36) NULL, `result` JSON NULL,
    `latitude` DOUBLE NOT NULL, `longitude` DOUBLE NOT NULL,
    `validUntil` DATETIME(3) NOT NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `alertId` VARCHAR(191) NULL,
    PRIMARY KEY (`id`),
    UNIQUE INDEX `area_intelligence_assessments_incidentId_requestKey_key` (`incidentId`, `requestKey`),
    UNIQUE INDEX `area_intelligence_assessments_alertId_key` (`alertId`),
    INDEX `area_intelligence_assessments_incidentId_createdAt_idx` (`incidentId`, `createdAt`),
    CONSTRAINT `area_intelligence_assessments_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `area_intelligence_assessments_alertId_fkey` FOREIGN KEY (`alertId`) REFERENCES `disaster_alerts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `rescue_team_readiness` (
    `teamId` VARCHAR(191) NOT NULL, `reportedBy` VARCHAR(191) NOT NULL,
    `available` BOOLEAN NOT NULL, `capacity` INTEGER NOT NULL, `capabilities` JSON NOT NULL,
    `latitude` DOUBLE NOT NULL, `longitude` DOUBLE NOT NULL, `reportedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`teamId`),
    CONSTRAINT `rescue_team_readiness_teamId_fkey` FOREIGN KEY (`teamId`) REFERENCES `rescue_teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `emergency_triage_runs` (
    `incidentId` VARCHAR(191) NOT NULL, `attempt` INTEGER NOT NULL,
    `engineVersion` VARCHAR(32) NOT NULL, `state` VARCHAR(24) NOT NULL,
    `result` JSON NOT NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`incidentId`, `attempt`),
    CONSTRAINT `emergency_triage_runs_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `emergency_triage`(`incidentId`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

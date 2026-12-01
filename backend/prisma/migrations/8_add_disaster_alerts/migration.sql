-- CreateTable
CREATE TABLE `disaster_alerts` (
    `id` VARCHAR(191) NOT NULL,
    `type` ENUM('FLOOD', 'FIRE', 'EARTHQUAKE', 'LANDSLIDE', 'ROAD_BLOCKAGE', 'MEDICAL', 'OTHER') NOT NULL,
    `title` VARCHAR(140) NOT NULL,
    `description` TEXT NOT NULL,
    `severity` ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'UNKNOWN') NOT NULL,
    `area` VARCHAR(140) NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `radiusKm` DOUBLE NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `publishedAt` DATETIME(3) NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'RESOLVED', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'DRAFT',
    `isDemo` BOOLEAN NOT NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `disaster_alerts_isDemo_status_expiresAt_idx`(`isDemo`, `status`, `expiresAt`),
    INDEX `disaster_alerts_isDemo_latitude_publishedAt_idx`(`isDemo`, `latitude`, `publishedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `disaster_alert_changes` (
    `alertId` VARCHAR(191) NOT NULL,
    `revision` INTEGER NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'RESOLVED', 'CANCELLED', 'EXPIRED') NOT NULL,
    `snapshot` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `disaster_alert_changes_actorId_idx`(`actorId`),
    PRIMARY KEY (`alertId`, `revision`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `disaster_alert_changes` ADD CONSTRAINT `disaster_alert_changes_alertId_fkey` FOREIGN KEY (`alertId`) REFERENCES `disaster_alerts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `disaster_alert_changes` ADD CONSTRAINT `disaster_alert_changes_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


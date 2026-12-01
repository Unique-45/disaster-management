-- AlterTable
ALTER TABLE `incident_reports` ADD COLUMN `reportKind` ENUM('STANDARD', 'QUICK_SOS') NOT NULL DEFAULT 'STANDARD';

-- CreateTable
CREATE TABLE `nearby_positions` (
    `userId` VARCHAR(191) NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `accuracyMeters` DOUBLE NOT NULL,
    `capturedAt` DATETIME(3) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,

    INDEX `nearby_positions_expiresAt_latitude_idx`(`expiresAt`, `latitude`),
    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nearby_emergency_events` (
    `incidentId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `processedAt` DATETIME(3) NULL,

    INDEX `nearby_emergency_events_processedAt_createdAt_idx`(`processedAt`, `createdAt`),
    PRIMARY KEY (`incidentId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nearby_notifications` (
    `id` VARCHAR(191) NOT NULL,
    `incidentId` VARCHAR(191) NOT NULL,
    `recipientId` VARCHAR(191) NOT NULL,
    `distanceBand` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `openedAt` DATETIME(3) NULL,
    `response` ENUM('NONE', 'OFFERED', 'DECLINED', 'WITHDRAWN') NOT NULL DEFAULT 'NONE',
    `respondedAt` DATETIME(3) NULL,

    INDEX `nearby_notifications_recipientId_createdAt_idx`(`recipientId`, `createdAt`),
    UNIQUE INDEX `nearby_notifications_incidentId_recipientId_key`(`incidentId`, `recipientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nearby_response_changes` (
    `id` VARCHAR(191) NOT NULL,
    `notificationId` VARCHAR(191) NOT NULL,
    `response` ENUM('NONE', 'OFFERED', 'DECLINED', 'WITHDRAWN') NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nearby_response_changes_notificationId_createdAt_idx`(`notificationId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nearby_positions` ADD CONSTRAINT `nearby_positions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nearby_emergency_events` ADD CONSTRAINT `nearby_emergency_events_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nearby_notifications` ADD CONSTRAINT `nearby_notifications_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `nearby_emergency_events`(`incidentId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nearby_notifications` ADD CONSTRAINT `nearby_notifications_recipientId_fkey` FOREIGN KEY (`recipientId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nearby_response_changes` ADD CONSTRAINT `nearby_response_changes_notificationId_fkey` FOREIGN KEY (`notificationId`) REFERENCES `nearby_notifications`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- AlterTable
ALTER TABLE `nearby_notifications` ADD COLUMN `acknowledgedAt` DATETIME(3) NULL,
    ADD COLUMN `communicationId` VARCHAR(191) NULL,
    MODIFY `incidentId` VARCHAR(191) NULL,
    MODIFY `distanceBand` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `communication_events` (
    `warningId` VARCHAR(191) NULL,
    `warningRevision` INTEGER NULL,
    `id` VARCHAR(191) NOT NULL,
    `eventKey` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(64) NOT NULL,
    `audience` VARCHAR(16) NOT NULL,
    `ownerId` VARCHAR(191) NULL,
    `assignmentId` VARCHAR(191) NULL,
    `synthetic` BOOLEAN NOT NULL,
    `priority` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `processedAt` DATETIME(3) NULL,
    `lastUserId` VARCHAR(191) NULL,

    UNIQUE INDEX `communication_events_eventKey_key`(`eventKey`),
    INDEX `communication_events_processedAt_priority_createdAt_idx`(`processedAt`, `priority`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `push_bindings` (
    `id` VARCHAR(191) NOT NULL,
    `deviceId` VARCHAR(191) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revokedAt` DATETIME(3) NULL,

    UNIQUE INDEX `push_bindings_deviceId_key`(`deviceId`),
    UNIQUE INDEX `push_bindings_tokenHash_key`(`tokenHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `push_attempts` (
    `id` VARCHAR(191) NOT NULL,
    `notificationId` VARCHAR(191) NOT NULL,
    `bindingId` VARCHAR(191) NOT NULL,
    `state` VARCHAR(24) NOT NULL DEFAULT 'QUEUED',
    `tries` INTEGER NOT NULL DEFAULT 0,
    `nextAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `acceptedAt` DATETIME(3) NULL,
    `deliveredAt` DATETIME(3) NULL,

    INDEX `push_attempts_state_nextAt_idx`(`state`, `nextAt`),
    UNIQUE INDEX `push_attempts_notificationId_bindingId_key`(`notificationId`, `bindingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `nearby_notifications_communicationId_recipientId_key` ON `nearby_notifications`(`communicationId`, `recipientId`);

-- AddForeignKey
ALTER TABLE `nearby_notifications` ADD CONSTRAINT `nearby_notifications_communicationId_fkey` FOREIGN KEY (`communicationId`) REFERENCES `communication_events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `communication_events` ADD CONSTRAINT `communication_events_warningId_warningRevision_fkey` FOREIGN KEY (`warningId`, `warningRevision`) REFERENCES `disaster_alert_changes`(`alertId`, `revision`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `communication_events` ADD CONSTRAINT `communication_events_assignmentId_fkey` FOREIGN KEY (`assignmentId`) REFERENCES `rescue_assignments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `push_bindings` ADD CONSTRAINT `push_bindings_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `auth_sessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `push_attempts` ADD CONSTRAINT `push_attempts_bindingId_fkey` FOREIGN KEY (`bindingId`) REFERENCES `push_bindings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `push_attempts` ADD CONSTRAINT `push_attempts_notificationId_fkey` FOREIGN KEY (`notificationId`) REFERENCES `nearby_notifications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Fence queued exercise wakes at the same commit as any session revocation.
CREATE TRIGGER communication_session_revoked AFTER UPDATE ON auth_sessions
FOR EACH ROW
UPDATE push_bindings b
LEFT JOIN push_attempts a ON a.bindingId = b.id AND a.state = 'QUEUED'
SET b.revokedAt = COALESCE(b.revokedAt, NEW.revokedAt), a.state = 'CANCELLED'
WHERE b.sessionId = NEW.id AND NEW.revokedAt IS NOT NULL AND OLD.revokedAt IS NULL;

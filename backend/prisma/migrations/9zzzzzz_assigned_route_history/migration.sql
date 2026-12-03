CREATE TABLE `assigned_route_recommendations` (
    `id` VARCHAR(191) NOT NULL,
    `order` BIGINT NOT NULL AUTO_INCREMENT,
    `assignmentId` VARCHAR(191) NOT NULL,
    `previousRouteId` VARCHAR(191) NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `revision` CHAR(64) NOT NULL,
    `contextRevision` CHAR(64) NOT NULL,
    `calculatedAt` DATETIME(3) NOT NULL,
    `validUntil` DATETIME(3) NOT NULL,
    `evidence` JSON NOT NULL,

    UNIQUE INDEX `assigned_route_recommendations_order_key`(`order`),
    INDEX `assigned_route_history_idx`(`assignmentId`, `order`),
    PRIMARY KEY (`id`),
    CONSTRAINT `assigned_route_recommendations_assignmentId_fkey`
        FOREIGN KEY (`assignmentId`) REFERENCES `rescue_assignments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

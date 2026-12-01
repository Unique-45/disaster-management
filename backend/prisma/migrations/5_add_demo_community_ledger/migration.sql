-- CreateTable
CREATE TABLE `community_listings` (
    `id` VARCHAR(191) NOT NULL,
    `ownerId` VARCHAR(191) NOT NULL,
    `kind` ENUM('REQUEST', 'OFFER') NOT NULL,
    `category` ENUM('FOOD', 'DRINKING_WATER', 'SHELTER', 'ESSENTIAL_SUPPLIES', 'MEDICAL_SUPPLIES', 'TRANSPORT', 'OTHER') NOT NULL,
    `description` TEXT NOT NULL,
    `area` VARCHAR(120) NOT NULL,
    `quantity` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `status` ENUM('OPEN', 'MATCHED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETION_SUBMITTED', 'FULFILLMENT_CONFIRMED', 'VERIFIED', 'CANCELLED', 'REJECTED') NOT NULL DEFAULT 'OPEN',

    INDEX `community_listings_ownerId_createdAt_idx`(`ownerId`, `createdAt`),
    INDEX `community_listings_status_category_kind_idx`(`status`, `category`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `community_matches` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `offerId` VARCHAR(191) NOT NULL,
    `incidentId` VARCHAR(191) NULL,
    `status` ENUM('OPEN', 'MATCHED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETION_SUBMITTED', 'FULFILLMENT_CONFIRMED', 'VERIFIED', 'CANCELLED', 'REJECTED') NOT NULL DEFAULT 'MATCHED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `community_matches_requestId_key`(`requestId`),
    UNIQUE INDEX `community_matches_offerId_key`(`offerId`),
    INDEX `community_matches_incidentId_idx`(`incidentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `community_match_events` (
    `id` VARCHAR(191) NOT NULL,
    `matchId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `status` ENUM('OPEN', 'MATCHED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETION_SUBMITTED', 'FULFILLMENT_CONFIRMED', 'VERIFIED', 'CANCELLED', 'REJECTED') NOT NULL,
    `reason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `community_match_events_matchId_createdAt_idx`(`matchId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `community_rewards` (
    `id` VARCHAR(191) NOT NULL,
    `matchId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `reviewerId` VARCHAR(191) NOT NULL,
    `kind` ENUM('CREDIT', 'REVERSAL') NOT NULL,
    `points` INTEGER NOT NULL,
    `policy` VARCHAR(191) NOT NULL,
    `reason` VARCHAR(500) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `community_rewards_userId_createdAt_idx`(`userId`, `createdAt`),
    UNIQUE INDEX `community_rewards_matchId_kind_key`(`matchId`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `community_listings` ADD CONSTRAINT `community_listings_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_matches` ADD CONSTRAINT `community_matches_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `community_listings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_matches` ADD CONSTRAINT `community_matches_offerId_fkey` FOREIGN KEY (`offerId`) REFERENCES `community_listings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_matches` ADD CONSTRAINT `community_matches_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_match_events` ADD CONSTRAINT `community_match_events_matchId_fkey` FOREIGN KEY (`matchId`) REFERENCES `community_matches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_match_events` ADD CONSTRAINT `community_match_events_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_rewards` ADD CONSTRAINT `community_rewards_matchId_fkey` FOREIGN KEY (`matchId`) REFERENCES `community_matches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_rewards` ADD CONSTRAINT `community_rewards_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_rewards` ADD CONSTRAINT `community_rewards_reviewerId_fkey` FOREIGN KEY (`reviewerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


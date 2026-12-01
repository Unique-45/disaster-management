-- AlterTable
ALTER TABLE `community_listings` ADD COLUMN `clientSubmissionId` VARCHAR(191) NULL,
    ADD COLUMN `incidentId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `community_listings_incidentId_idx` ON `community_listings`(`incidentId`);

-- CreateIndex
CREATE UNIQUE INDEX `community_listings_ownerId_clientSubmissionId_key` ON `community_listings`(`ownerId`, `clientSubmissionId`);

-- AddForeignKey
ALTER TABLE `community_listings` ADD CONSTRAINT `community_listings_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- AlterTable
ALTER TABLE `community_listings` MODIFY `category` ENUM('FOOD', 'DRINKING_WATER', 'SHELTER', 'ESSENTIAL_SUPPLIES', 'MEDICAL_SUPPLIES', 'TRANSPORT', 'OTHER', 'RESCUE_LOGISTICS') NOT NULL;

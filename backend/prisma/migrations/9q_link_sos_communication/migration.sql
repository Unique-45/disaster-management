-- AlterTable
ALTER TABLE `communication_events` ADD COLUMN `sourceIncidentId` VARCHAR(191) NULL;

-- AddForeignKey
ALTER TABLE `communication_events` ADD CONSTRAINT `communication_events_sourceIncidentId_fkey` FOREIGN KEY (`sourceIncidentId`) REFERENCES `incident_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


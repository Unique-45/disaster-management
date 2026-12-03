ALTER TABLE `communication_events`
  ADD COLUMN `destinationKind` VARCHAR(24) NULL,
  ADD COLUMN `destinationId` VARCHAR(191) NULL;

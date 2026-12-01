ALTER TABLE `users` ADD COLUMN `demoGroundReviewer` BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE `ground_report_photos` ADD COLUMN `sealedOriginal` MEDIUMBLOB NULL;

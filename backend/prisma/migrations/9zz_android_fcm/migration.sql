ALTER TABLE `push_bindings` ADD COLUMN `android` BOOLEAN NOT NULL DEFAULT false, ADD COLUMN `androidToken` BLOB NULL;
ALTER TABLE `push_attempts` ADD COLUMN `providerMessageId` VARCHAR(255) NULL;

ALTER TABLE `auth_abuse_buckets` MODIFY `scope` ENUM('REGISTRATION_SOURCE', 'VERIFICATION_MAILBOX', 'LOGIN_MAILBOX') NOT NULL;

ALTER TABLE `users` ADD COLUMN `rescueTeamId` VARCHAR(191) NULL;
CREATE INDEX `users_rescueTeamId_idx` ON `users`(`rescueTeamId`);
ALTER TABLE `users` ADD CONSTRAINT `users_rescueTeamId_fkey` FOREIGN KEY (`rescueTeamId`) REFERENCES `rescue_teams`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `auth_sessions` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `role` ENUM('CITIZEN', 'RESPONDER', 'OPERATOR', 'ADMIN') NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `auth_sessions_userId_revokedAt_expiresAt_idx`(`userId`, `revokedAt`, `expiresAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `auth_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

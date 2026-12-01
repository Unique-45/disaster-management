-- CreateTable
CREATE TABLE `user_credentials` (
    `userId` VARCHAR(191) NOT NULL,
    `emailAddress` VARCHAR(254) NOT NULL,
    `emailLookupKey` VARBINARY(254) NOT NULL,
    `passwordHash` VARCHAR(255) NULL,
    `emailVerifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_credentials_emailLookupKey_key`(`emailLookupKey`),
    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `email_verification_challenges` (
    `userId` VARCHAR(191) NOT NULL,
    `tokenDigest` BINARY(32) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `email_verification_challenges_tokenDigest_key`(`tokenDigest`),
    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `user_credentials` ADD CONSTRAINT `user_credentials_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `email_verification_challenges` ADD CONSTRAINT `email_verification_challenges_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user_credentials`(`userId`) ON DELETE CASCADE ON UPDATE CASCADE;

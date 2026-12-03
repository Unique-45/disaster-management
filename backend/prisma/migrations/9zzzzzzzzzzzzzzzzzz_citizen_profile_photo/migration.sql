CREATE TABLE `citizen_profile_photos` (
  `userId` VARCHAR(191) NOT NULL,
  `jpeg` MEDIUMBLOB NOT NULL,
  PRIMARY KEY (`userId`),
  CONSTRAINT `citizen_profile_photos_userId_fkey`
    FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

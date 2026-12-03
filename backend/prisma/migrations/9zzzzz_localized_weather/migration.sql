CREATE TABLE `localized_weather_assessments` (
    `id` VARCHAR(191) NOT NULL,
    `areaKey` VARCHAR(24) NOT NULL,
    `bucket` INTEGER NOT NULL,
    `evidenceKey` CHAR(64) NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `state` VARCHAR(24) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `leaseUntil` DATETIME(3) NULL,
    `leaseToken` CHAR(36) NULL,
    `retryAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `assessedAt` DATETIME(3) NULL,
    `validUntil` DATETIME(3) NOT NULL,
    `result` JSON NULL,
    `evidence` JSON NULL,

    UNIQUE INDEX `localized_weather_area_window_evidence_key` (`areaKey`, `bucket`, `evidenceKey`),
    INDEX `localized_weather_window` (`bucket`),
    INDEX `localized_weather_pending` (`state`, `retryAt`),
    INDEX `localized_weather_expiry` (`validUntil`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

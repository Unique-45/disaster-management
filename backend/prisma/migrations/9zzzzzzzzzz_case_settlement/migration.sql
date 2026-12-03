CREATE TABLE `operational_case_settlements` (
    `caseId` VARCHAR(191) NOT NULL,
    `source` VARCHAR(64) NOT NULL,
    `eventId` VARCHAR(96) NOT NULL,
    `reference` VARCHAR(96) NOT NULL,
    `digest` CHAR(64) NOT NULL,
    `amountMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `settledAt` DATETIME(3) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `case_settlement_event_key` (`source`, `eventId`),
    UNIQUE INDEX `case_settlement_reference_key` (`source`, `reference`),
    PRIMARY KEY (`caseId`),
    CONSTRAINT `operational_case_settlements_caseId_fkey` FOREIGN KEY (`caseId`)
        REFERENCES `operational_cases` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

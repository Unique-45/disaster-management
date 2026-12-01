ALTER TABLE `users`
    ADD COLUMN `accountLifecycleState` ENUM('PENDING_EMAIL_VERIFICATION', 'VERIFIED_AWAITING_ACTIVATION', 'ADMIN_DEACTIVATED') NULL,
    ADD CONSTRAINT `users_account_lifecycle_check` CHECK (
        `accountLifecycleState` IS NULL OR
        (`isActive` = FALSE AND (`accountLifecycleState` = 'ADMIN_DEACTIVATED' OR `role` = 'CITIZEN'))
    );

CREATE TABLE `auth_abuse_buckets` (
    `scope` ENUM('REGISTRATION_SOURCE', 'VERIFICATION_MAILBOX') NOT NULL,
    `keyDigest` BINARY(32) NOT NULL,
    `events` JSON NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`scope`, `keyDigest`),
    INDEX `auth_abuse_buckets_expiresAt_idx` (`expiresAt`),
    CONSTRAINT `auth_abuse_buckets_events_check` CHECK (
        JSON_TYPE(`events`) = 'ARRAY' AND
        JSON_LENGTH(`events`) <= CASE WHEN `scope` = 'REGISTRATION_SOURCE' THEN 10 ELSE 3 END
    )
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

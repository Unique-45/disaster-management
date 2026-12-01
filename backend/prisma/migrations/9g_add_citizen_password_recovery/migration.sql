CREATE TABLE citizen_password_recovery (
  userId VARCHAR(191) NOT NULL PRIMARY KEY,
  tokenDigest BINARY(32) NULL,
  expiresAt DATETIME(3) NULL,
  requests JSON NOT NULL,
  UNIQUE INDEX citizen_password_recovery_tokenDigest_key (tokenDigest),
  CONSTRAINT citizen_password_recovery_userId_fkey FOREIGN KEY (userId) REFERENCES user_credentials(userId) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT citizen_password_recovery_requests_check CHECK (JSON_TYPE(requests) = 'ARRAY' AND JSON_LENGTH(requests) <= 3)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

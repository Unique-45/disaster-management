CREATE TABLE citizen_refresh_tokens (
  digest BINARY(32) NOT NULL PRIMARY KEY,
  sessionId VARCHAR(191) NOT NULL,
  transport ENUM('WEB', 'NATIVE') NOT NULL,
  consumedAt DATETIME(3) NULL,
  INDEX citizen_refresh_tokens_sessionId_idx (sessionId),
  CONSTRAINT citizen_refresh_tokens_sessionId_fkey FOREIGN KEY (sessionId) REFERENCES auth_sessions(id) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

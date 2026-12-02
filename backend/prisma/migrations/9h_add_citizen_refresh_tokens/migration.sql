CREATE TYPE "RefreshTransport" AS ENUM ('WEB', 'NATIVE');

CREATE TABLE "citizen_refresh_tokens" (
  "digest" BYTEA NOT NULL,
  "sessionId" VARCHAR(191) NOT NULL,
  "transport" "RefreshTransport" NOT NULL,
  "consumedAt" TIMESTAMPTZ(3),

  CONSTRAINT "citizen_refresh_tokens_pkey" PRIMARY KEY ("digest"),
  CONSTRAINT "citizen_refresh_tokens_digest_len_check" CHECK (octet_length("digest") = 32),
  CONSTRAINT "citizen_refresh_tokens_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "auth_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "citizen_refresh_tokens_sessionId_idx" ON "citizen_refresh_tokens"("sessionId");

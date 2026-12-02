ALTER TYPE "AuthAbuseScope" ADD VALUE IF NOT EXISTS 'LOGIN_MAILBOX';

ALTER TABLE "users" ADD COLUMN "rescueTeamId" VARCHAR(191);
CREATE INDEX "users_rescueTeamId_idx" ON "users"("rescueTeamId");
ALTER TABLE "users" ADD CONSTRAINT "users_rescueTeamId_fkey" FOREIGN KEY ("rescueTeamId") REFERENCES "rescue_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "auth_sessions" (
    "id" VARCHAR(191) NOT NULL,
    "userId" VARCHAR(191) NOT NULL,
    "role" "UserRole" NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "auth_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "auth_sessions_userId_revokedAt_expiresAt_idx" ON "auth_sessions"("userId", "revokedAt", "expiresAt");

-- CreateEnum
CREATE TYPE "AccountLifecycleState" AS ENUM ('PENDING_EMAIL_VERIFICATION', 'VERIFIED_AWAITING_ACTIVATION', 'ADMIN_DEACTIVATED');

-- CreateEnum
CREATE TYPE "AuthAbuseScope" AS ENUM ('REGISTRATION_SOURCE', 'VERIFICATION_MAILBOX');

-- AlterTable
ALTER TABLE "users"
    ADD COLUMN "accountLifecycleState" "AccountLifecycleState",
    ADD CONSTRAINT "users_account_lifecycle_check" CHECK (
        "accountLifecycleState" IS NULL OR
        ("isActive" = FALSE AND ("accountLifecycleState" = 'ADMIN_DEACTIVATED' OR "role" = 'CITIZEN'))
    );

-- CreateTable
CREATE TABLE "auth_abuse_buckets" (
    "scope" "AuthAbuseScope" NOT NULL,
    "keyDigest" BYTEA NOT NULL,
    "events" JSONB NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "auth_abuse_buckets_pkey" PRIMARY KEY ("scope", "keyDigest"),
    CONSTRAINT "auth_abuse_buckets_keyDigest_len_check" CHECK (octet_length("keyDigest") = 32),
    CONSTRAINT "auth_abuse_buckets_events_check" CHECK (
        jsonb_typeof("events") = 'array' AND
        jsonb_array_length("events") <= CASE WHEN "scope" = 'REGISTRATION_SOURCE' THEN 10 ELSE 3 END
    )
);

-- CreateIndex
CREATE INDEX "auth_abuse_buckets_expiresAt_idx" ON "auth_abuse_buckets"("expiresAt");

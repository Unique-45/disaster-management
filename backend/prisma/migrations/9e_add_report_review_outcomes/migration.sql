ALTER TYPE "GroundReportStatus" ADD VALUE IF NOT EXISTS 'UNABLE_TO_VERIFY';
ALTER TYPE "GroundReportStatus" ADD VALUE IF NOT EXISTS 'CONFIRMED_FALSE';

ALTER TABLE "ground_report_reviews" ADD COLUMN "citizenReason" TEXT;
ALTER TABLE "community_rewards" ADD COLUMN "citizenReason" VARCHAR(500);

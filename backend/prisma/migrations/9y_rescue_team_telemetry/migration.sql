CREATE TYPE "RescueTeamAvailability" AS ENUM ('AVAILABLE', 'BUSY', 'OFF_DUTY');

ALTER TABLE "rescue_teams"
  ADD COLUMN "availability" "RescueTeamAvailability" NOT NULL DEFAULT 'AVAILABLE',
  ADD COLUMN "lastLatitude" DOUBLE PRECISION,
  ADD COLUMN "lastLongitude" DOUBLE PRECISION,
  ADD COLUMN "locationAccuracyMeters" DOUBLE PRECISION,
  ADD COLUMN "locationUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "availabilityUpdatedAt" TIMESTAMP(3);

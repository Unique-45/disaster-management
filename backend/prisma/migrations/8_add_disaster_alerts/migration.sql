-- CreateEnum
CREATE TYPE "DisasterAlertStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'RESOLVED', 'CANCELLED', 'EXPIRED');

-- CreateTable
CREATE TABLE "disaster_alerts" (
    "id" VARCHAR(191) NOT NULL,
    "type" "IncidentType" NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "SeverityLevel" NOT NULL,
    "area" VARCHAR(140) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "radiusKm" DOUBLE PRECISION NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "status" "DisasterAlertStatus" NOT NULL DEFAULT 'DRAFT',
    "isDemo" BOOLEAN NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "disaster_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disaster_alert_changes" (
    "alertId" VARCHAR(191) NOT NULL,
    "revision" INTEGER NOT NULL,
    "actorId" VARCHAR(191) NOT NULL,
    "status" "DisasterAlertStatus" NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "disaster_alert_changes_pkey" PRIMARY KEY ("alertId", "revision")
);

-- CreateIndex
CREATE INDEX "disaster_alerts_isDemo_status_expiresAt_idx" ON "disaster_alerts"("isDemo", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "disaster_alerts_isDemo_latitude_publishedAt_idx" ON "disaster_alerts"("isDemo", "latitude", "publishedAt");

-- CreateIndex
CREATE INDEX "disaster_alert_changes_actorId_idx" ON "disaster_alert_changes"("actorId");

-- AddForeignKey
ALTER TABLE "disaster_alert_changes" ADD CONSTRAINT "disaster_alert_changes_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "disaster_alerts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disaster_alert_changes" ADD CONSTRAINT "disaster_alert_changes_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

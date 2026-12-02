-- CreateEnum
CREATE TYPE "EmergencyReportKind" AS ENUM ('STANDARD', 'QUICK_SOS');

-- CreateEnum
CREATE TYPE "NearbyResponse" AS ENUM ('NONE', 'OFFERED', 'DECLINED', 'WITHDRAWN');

-- AlterTable
ALTER TABLE "incident_reports" ADD COLUMN "reportKind" "EmergencyReportKind" NOT NULL DEFAULT 'STANDARD';

-- CreateTable
CREATE TABLE "nearby_positions" (
    "userId" VARCHAR(191) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "accuracyMeters" DOUBLE PRECISION NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "nearby_positions_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "nearby_emergency_events" (
    "incidentId" VARCHAR(191) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "nearby_emergency_events_pkey" PRIMARY KEY ("incidentId")
);

-- CreateTable
CREATE TABLE "nearby_notifications" (
    "id" VARCHAR(191) NOT NULL,
    "incidentId" VARCHAR(191) NOT NULL,
    "recipientId" VARCHAR(191) NOT NULL,
    "distanceBand" VARCHAR(191) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openedAt" TIMESTAMP(3),
    "response" "NearbyResponse" NOT NULL DEFAULT 'NONE',
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "nearby_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nearby_response_changes" (
    "id" VARCHAR(191) NOT NULL,
    "notificationId" VARCHAR(191) NOT NULL,
    "response" "NearbyResponse" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nearby_response_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "nearby_positions_expiresAt_latitude_idx" ON "nearby_positions"("expiresAt", "latitude");

-- CreateIndex
CREATE INDEX "nearby_emergency_events_processedAt_createdAt_idx" ON "nearby_emergency_events"("processedAt", "createdAt");

-- CreateIndex
CREATE INDEX "nearby_notifications_recipientId_createdAt_idx" ON "nearby_notifications"("recipientId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "nearby_notifications_incidentId_recipientId_key" ON "nearby_notifications"("incidentId", "recipientId");

-- CreateIndex
CREATE INDEX "nearby_response_changes_notificationId_createdAt_idx" ON "nearby_response_changes"("notificationId", "createdAt");

-- AddForeignKey
ALTER TABLE "nearby_positions" ADD CONSTRAINT "nearby_positions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nearby_emergency_events" ADD CONSTRAINT "nearby_emergency_events_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nearby_notifications" ADD CONSTRAINT "nearby_notifications_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "nearby_emergency_events"("incidentId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nearby_notifications" ADD CONSTRAINT "nearby_notifications_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nearby_response_changes" ADD CONSTRAINT "nearby_response_changes_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "nearby_notifications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

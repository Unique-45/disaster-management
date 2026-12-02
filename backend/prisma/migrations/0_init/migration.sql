-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CITIZEN', 'RESPONDER', 'OPERATOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "IncidentType" AS ENUM ('FLOOD', 'FIRE', 'EARTHQUAKE', 'LANDSLIDE', 'ROAD_BLOCKAGE', 'MEDICAL', 'OTHER');

-- CreateEnum
CREATE TYPE "SeverityLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "LocationSource" AS ENUM ('GPS', 'USER_PIN', 'LAST_KNOWN');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('RECEIVED', 'UNDER_REVIEW', 'VERIFIED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'VERIFIED', 'REJECTED', 'NEEDS_MORE_INFORMATION', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "RoadConditionStatus" AS ENUM ('ACTIVE', 'CLEARED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "AssistanceType" AS ENUM ('FIRST_AID', 'TRANSPORT', 'FOOD_WATER', 'SHELTER', 'PHYSICAL_LABOR', 'EQUIPMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "AssistanceOfferStatus" AS ENUM ('OFFERED', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'IN_PROGRESS', 'COMPLETED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RescueTeamType" AS ENUM ('MEDICAL', 'EVACUATION', 'FIRE_RESCUE', 'GENERAL_RELIEF', 'LOGISTICS');

-- CreateEnum
CREATE TYPE "RescueAssignmentStatus" AS ENUM ('UNASSIGNED', 'ASSIGNED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE', 'COMPLETED', 'CANCELLED', 'UNABLE_TO_RESPOND');

-- CreateEnum
CREATE TYPE "WeatherAlertStatus" AS ENUM ('ACTIVE', 'UPCOMING', 'EXPIRED', 'STALE', 'UNKNOWN');

-- CreateTable
CREATE TABLE "users" (
    "id" VARCHAR(191) NOT NULL,
    "displayName" VARCHAR(191),
    "role" "UserRole" NOT NULL DEFAULT 'CITIZEN',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incident_reports" (
    "id" VARCHAR(191) NOT NULL,
    "clientSubmissionId" VARCHAR(191) NOT NULL,
    "reporterId" VARCHAR(191),
    "incidentType" "IncidentType" NOT NULL,
    "description" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "severity" "SeverityLevel" NOT NULL DEFAULT 'UNKNOWN',
    "createdAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locationCapturedAt" TIMESTAMP(3),
    "locationSource" "LocationSource",
    "photoReference" VARCHAR(191),
    "status" "IncidentStatus" NOT NULL DEFAULT 'RECEIVED',
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incident_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incident_status_history" (
    "id" VARCHAR(191) NOT NULL,
    "incidentId" VARCHAR(191) NOT NULL,
    "previousStatus" "IncidentStatus",
    "newStatus" "IncidentStatus" NOT NULL,
    "changedByUserId" VARCHAR(191),
    "reason" TEXT,
    "requestId" VARCHAR(191),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "incident_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "road_closures" (
    "id" VARCHAR(191) NOT NULL,
    "reportedByUserId" VARCHAR(191),
    "description" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "source" VARCHAR(191) NOT NULL,
    "reportedAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "status" "RoadConditionStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "road_closures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assistance_offers" (
    "id" VARCHAR(191) NOT NULL,
    "incidentId" VARCHAR(191) NOT NULL,
    "offeredByUserId" VARCHAR(191) NOT NULL,
    "assistanceType" "AssistanceType" NOT NULL,
    "message" TEXT,
    "status" "AssistanceOfferStatus" NOT NULL DEFAULT 'OFFERED',
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assistance_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_teams" (
    "id" VARCHAR(191) NOT NULL,
    "name" VARCHAR(191) NOT NULL,
    "teamType" "RescueTeamType" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rescue_teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_assignments" (
    "id" VARCHAR(191) NOT NULL,
    "incidentId" VARCHAR(191) NOT NULL,
    "rescueTeamId" VARCHAR(191) NOT NULL,
    "status" "RescueAssignmentStatus" NOT NULL DEFAULT 'ASSIGNED',
    "assignedByUserId" VARCHAR(191),
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "notes" TEXT,

    CONSTRAINT "rescue_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weather_alerts" (
    "id" VARCHAR(191) NOT NULL,
    "source" VARCHAR(191) NOT NULL,
    "sourceAlertId" VARCHAR(191) NOT NULL,
    "alertType" VARCHAR(191) NOT NULL,
    "severity" VARCHAR(191) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "validFrom" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "coverage" TEXT,
    "sourceReference" VARCHAR(191),
    "retrievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "WeatherAlertStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weather_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "incident_reports_clientSubmissionId_key" ON "incident_reports"("clientSubmissionId");

-- CreateIndex
CREATE INDEX "incident_reports_status_idx" ON "incident_reports"("status");

-- CreateIndex
CREATE INDEX "incident_reports_incidentType_idx" ON "incident_reports"("incidentType");

-- CreateIndex
CREATE INDEX "incident_reports_severity_idx" ON "incident_reports"("severity");

-- CreateIndex
CREATE INDEX "incident_reports_createdAt_idx" ON "incident_reports"("createdAt");

-- CreateIndex
CREATE INDEX "incident_reports_latitude_longitude_idx" ON "incident_reports"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "incident_status_history_incidentId_idx" ON "incident_status_history"("incidentId");

-- CreateIndex
CREATE INDEX "incident_status_history_createdAt_idx" ON "incident_status_history"("createdAt");

-- CreateIndex
CREATE INDEX "road_closures_status_idx" ON "road_closures"("status");

-- CreateIndex
CREATE INDEX "road_closures_verificationStatus_idx" ON "road_closures"("verificationStatus");

-- CreateIndex
CREATE INDEX "road_closures_latitude_longitude_idx" ON "road_closures"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "assistance_offers_incidentId_idx" ON "assistance_offers"("incidentId");

-- CreateIndex
CREATE INDEX "assistance_offers_offeredByUserId_idx" ON "assistance_offers"("offeredByUserId");

-- CreateIndex
CREATE INDEX "assistance_offers_status_idx" ON "assistance_offers"("status");

-- CreateIndex
CREATE UNIQUE INDEX "rescue_teams_name_key" ON "rescue_teams"("name");

-- CreateIndex
CREATE INDEX "rescue_teams_teamType_idx" ON "rescue_teams"("teamType");

-- CreateIndex
CREATE INDEX "rescue_teams_isActive_idx" ON "rescue_teams"("isActive");

-- CreateIndex
CREATE INDEX "rescue_assignments_incidentId_idx" ON "rescue_assignments"("incidentId");

-- CreateIndex
CREATE INDEX "rescue_assignments_rescueTeamId_idx" ON "rescue_assignments"("rescueTeamId");

-- CreateIndex
CREATE INDEX "rescue_assignments_status_idx" ON "rescue_assignments"("status");

-- CreateIndex
CREATE INDEX "weather_alerts_status_idx" ON "weather_alerts"("status");

-- CreateIndex
CREATE INDEX "weather_alerts_issuedAt_idx" ON "weather_alerts"("issuedAt");

-- CreateIndex
CREATE INDEX "weather_alerts_expiresAt_idx" ON "weather_alerts"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "weather_alerts_source_sourceAlertId_key" ON "weather_alerts"("source", "sourceAlertId");

-- AddForeignKey
ALTER TABLE "incident_reports" ADD CONSTRAINT "incident_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_status_history" ADD CONSTRAINT "incident_status_history_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_status_history" ADD CONSTRAINT "incident_status_history_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "road_closures" ADD CONSTRAINT "road_closures_reportedByUserId_fkey" FOREIGN KEY ("reportedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assistance_offers" ADD CONSTRAINT "assistance_offers_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assistance_offers" ADD CONSTRAINT "assistance_offers_offeredByUserId_fkey" FOREIGN KEY ("offeredByUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rescue_assignments" ADD CONSTRAINT "rescue_assignments_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rescue_assignments" ADD CONSTRAINT "rescue_assignments_rescueTeamId_fkey" FOREIGN KEY ("rescueTeamId") REFERENCES "rescue_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rescue_assignments" ADD CONSTRAINT "rescue_assignments_assignedByUserId_fkey" FOREIGN KEY ("assignedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

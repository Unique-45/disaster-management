-- AlterTable
ALTER TABLE "ground_reports"
    ADD COLUMN "assessmentAttempts" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "assessmentFailedAt" TIMESTAMP(3),
    ADD COLUMN "assessmentLeaseUntil" TIMESTAMP(3),
    ADD COLUMN "assessmentRetryAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "emergency_triage" (
    "incidentId" VARCHAR(191) NOT NULL,
    "priority" "SeverityLevel" NOT NULL DEFAULT 'HIGH',
    "engineVersion" VARCHAR(32) NOT NULL,
    "factors" JSONB,
    "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assessedAt" TIMESTAMP(3),

    CONSTRAINT "emergency_triage_pkey" PRIMARY KEY ("incidentId")
);

-- CreateIndex
CREATE INDEX "emergency_triage_assessedAt_queuedAt_idx" ON "emergency_triage"("assessedAt", "queuedAt");

-- CreateIndex
CREATE INDEX "ground_reports_assessment_queue_idx" ON "ground_reports"("assessmentAt", "assessmentRetryAt", "createdAt");

-- AddForeignKey
ALTER TABLE "emergency_triage" ADD CONSTRAINT "emergency_triage_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preserve existing values and add an explicit further-evidence decision.
ALTER TYPE "GroundReportStatus" ADD VALUE IF NOT EXISTS 'NEEDS_MORE_INFORMATION';

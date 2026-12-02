-- CreateEnum
CREATE TYPE "GroundReportStatus" AS ENUM ('RECEIVED', 'VERIFIED', 'REJECTED');

-- CreateTable
CREATE TABLE "ground_reports" (
    "id" VARCHAR(191) NOT NULL,
    "reporterId" VARCHAR(191) NOT NULL,
    "clientSubmissionId" VARCHAR(191) NOT NULL,
    "submissionDigest" CHAR(64) NOT NULL,
    "type" "IncidentType" NOT NULL,
    "description" TEXT NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "locationAccuracyM" DOUBLE PRECISION,
    "locationCapturedAt" TIMESTAMP(3),
    "imageJpeg" BYTEA,
    "assessment" JSONB,
    "assessmentAt" TIMESTAMP(3),
    "status" "GroundReportStatus" NOT NULL DEFAULT 'RECEIVED',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "incidentId" VARCHAR(191),
    "relatedId" VARCHAR(191),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ground_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ground_report_reviews" (
    "reportId" VARCHAR(191) NOT NULL,
    "revision" INTEGER NOT NULL,
    "actorId" VARCHAR(191) NOT NULL,
    "status" "GroundReportStatus" NOT NULL,
    "notes" TEXT NOT NULL,
    "incidentId" VARCHAR(191),
    "relatedId" VARCHAR(191),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ground_report_reviews_pkey" PRIMARY KEY ("reportId", "revision")
);

-- CreateIndex
CREATE INDEX "ground_reports_status_createdAt_idx" ON "ground_reports"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ground_reports_incidentId_status_idx" ON "ground_reports"("incidentId", "status");

-- CreateIndex
CREATE INDEX "ground_reports_relatedId_idx" ON "ground_reports"("relatedId");

-- CreateIndex
CREATE UNIQUE INDEX "ground_reports_reporterId_clientSubmissionId_key" ON "ground_reports"("reporterId", "clientSubmissionId");

-- CreateIndex
CREATE INDEX "ground_report_reviews_actorId_idx" ON "ground_report_reviews"("actorId");

-- AddForeignKey
ALTER TABLE "ground_reports" ADD CONSTRAINT "ground_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ground_reports" ADD CONSTRAINT "ground_reports_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ground_reports" ADD CONSTRAINT "ground_reports_relatedId_fkey" FOREIGN KEY ("relatedId") REFERENCES "ground_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ground_report_reviews" ADD CONSTRAINT "ground_report_reviews_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "ground_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ground_report_reviews" ADD CONSTRAINT "ground_report_reviews_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

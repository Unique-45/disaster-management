ALTER TABLE "ground_reports" ADD COLUMN "assessmentGeneration" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE "ground_assessment_runs" (
  "id" VARCHAR(191) NOT NULL,
  "reportId" VARCHAR(191) NOT NULL,
  "generation" INTEGER NOT NULL,
  "attempt" INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "outcome" VARCHAR(24) NOT NULL,
  "result" JSONB,

  CONSTRAINT "ground_assessment_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ground_assessment_runs_reportId_fkey" FOREIGN KEY ("reportId")
    REFERENCES "ground_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ground_assessment_runs_reportId_generation_attempt_key" ON "ground_assessment_runs"("reportId", "generation", "attempt");

INSERT INTO "ground_assessment_runs" ("id", "reportId", "generation", "attempt", "createdAt", "outcome", "result")
SELECT gen_random_uuid()::text, "id", 0, 0, COALESCE("assessmentAt", "updatedAt"), 'LEGACY_TEXT', "assessment"
FROM "ground_reports" WHERE "assessment" IS NOT NULL;

UPDATE "ground_reports" SET "assessmentAt" = NULL, "assessmentAttempts" = 0, "assessmentLeaseUntil" = NULL,
  "assessmentRetryAt" = NULL, "assessmentFailedAt" = NULL WHERE "submittedPhotoCount" IS NOT NULL;

CREATE INDEX "ground_report_photos_sourceSha256_idx" ON "ground_report_photos"("sourceSha256");

ALTER TABLE "case_custody_events"
  DROP CONSTRAINT "custody_one_parent",
  ADD COLUMN "groundReportId" VARCHAR(191),
  ADD CONSTRAINT "case_custody_events_groundReportId_fkey" FOREIGN KEY ("groundReportId")
    REFERENCES "ground_reports"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "custody_one_resource_parent" CHECK (
    (CASE WHEN "caseId" IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN "missingPersonId" IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN "matchId" IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN "groundReportId" IS NOT NULL THEN 1 ELSE 0 END) = 1
  );

CREATE INDEX "case_custody_events_groundReportId_actorId_action_idx" ON "case_custody_events"("groundReportId", "actorId", "action");

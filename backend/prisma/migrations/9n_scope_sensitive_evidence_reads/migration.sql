-- DropForeignKey
ALTER TABLE "case_custody_events" DROP CONSTRAINT "case_custody_events_caseId_fkey";

-- AlterTable
ALTER TABLE "missing_person_exercise_events" ADD COLUMN "protectedReference" BYTEA;

-- AlterTable
ALTER TABLE "case_custody_events"
    ADD COLUMN "matchId" VARCHAR(191),
    ADD COLUMN "missingPersonId" VARCHAR(191),
    ALTER COLUMN "caseId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "case_custody_events" ADD CONSTRAINT "case_custody_events_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "community_matches"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "case_custody_events" ADD CONSTRAINT "case_custody_events_missingPersonId_fkey" FOREIGN KEY ("missingPersonId") REFERENCES "missing_person_exercises"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "case_custody_events" ADD CONSTRAINT "case_custody_events_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "relief_exercise_cases"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "case_custody_events" ADD CONSTRAINT "custody_one_parent"
CHECK (
  (CASE WHEN "caseId" IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN "missingPersonId" IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN "matchId" IS NOT NULL THEN 1 ELSE 0 END) = 1
);

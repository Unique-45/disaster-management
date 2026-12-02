-- AlterTable
ALTER TABLE "community_match_events"
    ADD COLUMN "protectedEvidence" BYTEA,
    ADD COLUMN "reviewerId" VARCHAR(191);

-- AddForeignKey
ALTER TABLE "community_match_events" ADD CONSTRAINT "community_match_events_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

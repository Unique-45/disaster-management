-- AlterTable
ALTER TABLE "community_listings"
    ADD COLUMN "clientSubmissionId" VARCHAR(191),
    ADD COLUMN "incidentId" VARCHAR(191);

-- CreateIndex
CREATE INDEX "community_listings_incidentId_idx" ON "community_listings"("incidentId");

-- CreateIndex
CREATE UNIQUE INDEX "community_listings_ownerId_clientSubmissionId_key" ON "community_listings"("ownerId", "clientSubmissionId");

-- AddForeignKey
ALTER TABLE "community_listings" ADD CONSTRAINT "community_listings_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterEnum
ALTER TYPE "CommunityCategory" ADD VALUE IF NOT EXISTS 'RESCUE_LOGISTICS';

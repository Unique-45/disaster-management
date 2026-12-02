-- CreateEnum
CREATE TYPE "CommunityKind" AS ENUM ('REQUEST', 'OFFER');

-- CreateEnum
CREATE TYPE "CommunityCategory" AS ENUM ('FOOD', 'DRINKING_WATER', 'SHELTER', 'ESSENTIAL_SUPPLIES', 'MEDICAL_SUPPLIES', 'TRANSPORT', 'OTHER');

-- CreateEnum
CREATE TYPE "CommunityStatus" AS ENUM ('OPEN', 'MATCHED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETION_SUBMITTED', 'FULFILLMENT_CONFIRMED', 'VERIFIED', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CommunityRewardKind" AS ENUM ('CREDIT', 'REVERSAL');

-- CreateTable
CREATE TABLE "community_listings" (
    "id" VARCHAR(191) NOT NULL,
    "ownerId" VARCHAR(191) NOT NULL,
    "kind" "CommunityKind" NOT NULL,
    "category" "CommunityCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "area" VARCHAR(120) NOT NULL,
    "quantity" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "CommunityStatus" NOT NULL DEFAULT 'OPEN',

    CONSTRAINT "community_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_matches" (
    "id" VARCHAR(191) NOT NULL,
    "requestId" VARCHAR(191) NOT NULL,
    "offerId" VARCHAR(191) NOT NULL,
    "incidentId" VARCHAR(191),
    "status" "CommunityStatus" NOT NULL DEFAULT 'MATCHED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_match_events" (
    "id" VARCHAR(191) NOT NULL,
    "matchId" VARCHAR(191) NOT NULL,
    "actorId" VARCHAR(191) NOT NULL,
    "status" "CommunityStatus" NOT NULL,
    "reason" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_match_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_rewards" (
    "id" VARCHAR(191) NOT NULL,
    "matchId" VARCHAR(191) NOT NULL,
    "userId" VARCHAR(191) NOT NULL,
    "reviewerId" VARCHAR(191) NOT NULL,
    "kind" "CommunityRewardKind" NOT NULL,
    "points" INTEGER NOT NULL,
    "policy" VARCHAR(191) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_rewards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "community_listings_ownerId_createdAt_idx" ON "community_listings"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "community_listings_status_category_kind_idx" ON "community_listings"("status", "category", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "community_matches_requestId_key" ON "community_matches"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "community_matches_offerId_key" ON "community_matches"("offerId");

-- CreateIndex
CREATE INDEX "community_matches_incidentId_idx" ON "community_matches"("incidentId");

-- CreateIndex
CREATE INDEX "community_match_events_matchId_createdAt_idx" ON "community_match_events"("matchId", "createdAt");

-- CreateIndex
CREATE INDEX "community_rewards_userId_createdAt_idx" ON "community_rewards"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "community_rewards_matchId_kind_key" ON "community_rewards"("matchId", "kind");

-- AddForeignKey
ALTER TABLE "community_listings" ADD CONSTRAINT "community_listings_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_matches" ADD CONSTRAINT "community_matches_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "community_listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_matches" ADD CONSTRAINT "community_matches_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "community_listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_matches" ADD CONSTRAINT "community_matches_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_match_events" ADD CONSTRAINT "community_match_events_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "community_matches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_match_events" ADD CONSTRAINT "community_match_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_rewards" ADD CONSTRAINT "community_rewards_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "community_matches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_rewards" ADD CONSTRAINT "community_rewards_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_rewards" ADD CONSTRAINT "community_rewards_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

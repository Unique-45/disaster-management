CREATE TABLE "ground_reward_policy_changes" (
  "id" SERIAL NOT NULL,
  "state" VARCHAR(12) NOT NULL,
  "version" VARCHAR(60) NOT NULL,
  "authority" VARCHAR(191) NOT NULL,
  "approvalRef" VARCHAR(191),
  "termsRef" VARCHAR(191),
  "reconciliationRef" VARCHAR(191),
  "appealRef" VARCHAR(191),
  "effectiveAt" TIMESTAMPTZ(3) NOT NULL,
  "recordedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ground_reward_policy_changes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ground_policy_state" CHECK (
    "state" = 'DISABLED' OR
    ("state" = 'ACTIVE' AND "approvalRef" IS NOT NULL AND "termsRef" IS NOT NULL AND "reconciliationRef" IS NOT NULL AND "appealRef" IS NOT NULL)
  )
);

INSERT INTO "ground_reward_policy_changes" ("state", "version", "authority", "effectiveAt")
VALUES ('DISABLED', 'ground-v1', 'SRS 1.4 OD-12 pending owner activation', CURRENT_TIMESTAMP);

ALTER TABLE "ground_report_reviews" ADD COLUMN "rewardEvidence" VARCHAR(20);
ALTER TYPE "CommunityRewardKind" ADD VALUE IF NOT EXISTS 'GROUND_CREDIT';
ALTER TYPE "CommunityRewardKind" ADD VALUE IF NOT EXISTS 'GROUND_REVERSAL';

ALTER TABLE "community_rewards"
  ALTER COLUMN "matchId" DROP NOT NULL,
  ADD COLUMN "groundReportId" VARCHAR(191),
  ADD COLUMN "reviewRevision" INTEGER,
  ADD COLUMN "originalId" VARCHAR(191),
  ADD COLUMN "policyChangeId" INTEGER,
  ADD COLUMN "policyEffectiveAt" TIMESTAMPTZ(3),
  ADD CONSTRAINT "community_rewards_ground_review_fkey" FOREIGN KEY ("groundReportId", "reviewRevision")
    REFERENCES "ground_report_reviews"("reportId", "revision") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "community_rewards_originalId_fkey" FOREIGN KEY ("originalId") REFERENCES "community_rewards"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "community_rewards_policyChangeId_fkey" FOREIGN KEY ("policyChangeId") REFERENCES "ground_reward_policy_changes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "community_rewards_groundReportId_kind_key" ON "community_rewards"("groundReportId", "kind");
CREATE UNIQUE INDEX "community_rewards_originalId_key" ON "community_rewards"("originalId");

-- Policy transitions are deployment-controlled append operations. An ordinary
-- application account needs SELECT only on this register.
CREATE OR REPLACE FUNCTION ground_policy_no_update_fn() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Append a new ground reward policy decision' USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION ground_policy_no_delete_fn() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Preserve ground reward policy history' USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ground_policy_no_update" BEFORE UPDATE ON "ground_reward_policy_changes"
FOR EACH ROW EXECUTE FUNCTION ground_policy_no_update_fn();

CREATE TRIGGER "ground_policy_no_delete" BEFORE DELETE ON "ground_reward_policy_changes"
FOR EACH ROW EXECUTE FUNCTION ground_policy_no_delete_fn();

CREATE OR REPLACE FUNCTION ground_ledger_source_fn() RETURNS TRIGGER AS $$
BEGIN
  IF NEW."kind"::text IN ('GROUND_CREDIT', 'GROUND_REVERSAL') THEN
    IF NEW."matchId" IS NOT NULL OR NEW."groundReportId" IS NULL OR NEW."reviewRevision" IS NULL
       OR NEW."policyChangeId" IS NULL OR NEW."policyEffectiveAt" IS NULL
       OR (NEW."kind"::text = 'GROUND_CREDIT' AND (NEW."originalId" IS NOT NULL OR NEW."points" <> 5))
       OR (NEW."kind"::text = 'GROUND_REVERSAL' AND (NEW."originalId" IS NULL OR NEW."points" <> -5))
    THEN
      RAISE EXCEPTION 'Invalid ground reward source or amount' USING ERRCODE = 'P0001';
    END IF;
  ELSIF NEW."matchId" IS NULL OR NEW."groundReportId" IS NOT NULL OR NEW."originalId" IS NOT NULL THEN
    RAISE EXCEPTION 'Invalid assistance reward source' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION ground_ledger_no_update_fn() RETURNS TRIGGER AS $$
BEGIN
  IF OLD."groundReportId" IS NOT NULL OR NEW."groundReportId" IS NOT NULL THEN
    RAISE EXCEPTION 'Append a ground reward correction' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION ground_ledger_no_delete_fn() RETURNS TRIGGER AS $$
BEGIN
  IF OLD."groundReportId" IS NOT NULL THEN
    RAISE EXCEPTION 'Preserve original ground reward' USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ground_ledger_source" BEFORE INSERT ON "community_rewards"
FOR EACH ROW EXECUTE FUNCTION ground_ledger_source_fn();

CREATE TRIGGER "ground_ledger_no_update" BEFORE UPDATE ON "community_rewards"
FOR EACH ROW EXECUTE FUNCTION ground_ledger_no_update_fn();

CREATE TRIGGER "ground_ledger_no_delete" BEFORE DELETE ON "community_rewards"
FOR EACH ROW EXECUTE FUNCTION ground_ledger_no_delete_fn();

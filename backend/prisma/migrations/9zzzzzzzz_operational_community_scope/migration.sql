ALTER TABLE ground_reports ADD COLUMN communityJurisdiction VARCHAR(64) NULL,
  ADD INDEX ground_reports_communityJurisdiction_idx (communityJurisdiction);
ALTER TABLE community_listings ADD COLUMN communityJurisdiction VARCHAR(64) NULL,
  ADD INDEX community_listings_communityJurisdiction_idx (communityJurisdiction);
ALTER TABLE ground_penalty_policies ADD COLUMN jurisdictionKey VARCHAR(64) NULL;

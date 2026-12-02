CREATE TYPE "JurisdictionStaffRole" AS ENUM ('ADMIN', 'OPERATOR');
CREATE TYPE "JurisdictionPermission" AS ENUM ('READ', 'LOCATION', 'REVIEW', 'ASSIGN', 'NOTIFY');

ALTER TABLE "incident_reports" ADD COLUMN "jurisdictionKey" VARCHAR(64);
CREATE INDEX "incident_jurisdiction_idx" ON "incident_reports"("jurisdictionKey");

ALTER TABLE "rescue_teams" ADD COLUMN "jurisdictionKey" VARCHAR(64);
CREATE INDEX "team_jurisdiction_idx" ON "rescue_teams"("jurisdictionKey");

CREATE TABLE "staff_jurisdiction_grants" (
  "userId" VARCHAR(191) NOT NULL,
  "role" "JurisdictionStaffRole" NOT NULL,
  "jurisdictionKey" VARCHAR(64) NOT NULL,
  "permission" "JurisdictionPermission" NOT NULL,
  "validFrom" TIMESTAMPTZ(3) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "revokedAt" TIMESTAMPTZ(3),

  CONSTRAINT "staff_jurisdiction_grants_pkey" PRIMARY KEY ("userId", "role", "jurisdictionKey", "permission"),
  CONSTRAINT "staff_grant_user_fk" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "staff_grant_validity" CHECK ("expiresAt" > "validFrom")
);

CREATE INDEX "staff_grant_scope_idx" ON "staff_jurisdiction_grants"("jurisdictionKey", "permission");

CREATE TABLE "incident_location_access" (
  "id" VARCHAR(191) NOT NULL,
  "actorId" VARCHAR(191) NOT NULL,
  "incidentId" VARCHAR(191) NOT NULL,
  "accessedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "incident_location_access_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "incident_location_actor_idx" ON "incident_location_access"("actorId", "accessedAt");
CREATE INDEX "incident_location_incident_idx" ON "incident_location_access"("incidentId", "accessedAt");

CREATE OR REPLACE FUNCTION incident_location_access_append_only_fn() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Location access history is append-only' USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "incident_location_access_no_update" BEFORE UPDATE ON "incident_location_access"
  FOR EACH ROW EXECUTE FUNCTION incident_location_access_append_only_fn();

CREATE TRIGGER "incident_location_access_no_delete" BEFORE DELETE ON "incident_location_access"
  FOR EACH ROW EXECUTE FUNCTION incident_location_access_append_only_fn();

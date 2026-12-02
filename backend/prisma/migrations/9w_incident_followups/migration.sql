CREATE TABLE "incident_followups" (
  "incidentId" VARCHAR(191) NOT NULL,
  "submissionId" VARCHAR(36) NOT NULL,
  "authorId" VARCHAR(191) NOT NULL,
  "message" VARCHAR(1000) NOT NULL,
  "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "incident_followups_pkey" PRIMARY KEY ("incidentId", "submissionId"),
  CONSTRAINT "incident_followups_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "incident_followups_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "incident_followups_authorId_idx" ON "incident_followups"("authorId");

ALTER TYPE "CommunityStatus" ADD VALUE IF NOT EXISTS 'ALTERNATIVE_EVIDENCE_REVIEW';
ALTER TYPE "CommunityStatus" ADD VALUE IF NOT EXISTS 'UNABLE_TO_VERIFY';

CREATE TABLE "relief_exercise_stock" (
  "id" VARCHAR(191) NOT NULL,
  "ownerId" VARCHAR(191) NOT NULL,
  "category" VARCHAR(32) NOT NULL,
  "agency" VARCHAR(80) NOT NULL,
  "area" VARCHAR(80) NOT NULL,
  "unit" VARCHAR(80) NOT NULL,
  "total" INTEGER NOT NULL,
  "available" INTEGER NOT NULL,
  "countedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "relief_exercise_stock_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "relief_stock_balance_check" CHECK ("available" >= 0 AND "available" <= "total" AND "total" > 0),
  CONSTRAINT "relief_exercise_stock_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "relief_exercise_cases" (
  "id" VARCHAR(191) NOT NULL,
  "ownerId" VARCHAR(191) NOT NULL,
  "stockId" VARCHAR(191),
  "incidentId" VARCHAR(191),
  "kind" VARCHAR(32) NOT NULL,
  "category" VARCHAR(32),
  "reference" VARCHAR(80) NOT NULL,
  "area" VARCHAR(80) NOT NULL,
  "unit" VARCHAR(80),
  "quantity" INTEGER,
  "dueAt" TIMESTAMPTZ(3),
  "status" VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "relief_exercise_cases_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "relief_exercise_cases_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "relief_exercise_cases_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "relief_exercise_cases_stockId_fkey" FOREIGN KEY ("stockId") REFERENCES "relief_exercise_stock"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "relief_exercise_cases_ownerId_id_idx" ON "relief_exercise_cases"("ownerId", "id");

CREATE TABLE "relief_exercise_events" (
  "caseId" VARCHAR(191) NOT NULL,
  "revision" INTEGER NOT NULL,
  "actorId" VARCHAR(191) NOT NULL,
  "action" VARCHAR(32) NOT NULL,
  "reference" VARCHAR(80) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "relief_exercise_events_pkey" PRIMARY KEY ("caseId", "revision"),
  CONSTRAINT "relief_exercise_events_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "relief_exercise_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "relief_exercise_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

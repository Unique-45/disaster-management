CREATE TABLE "area_risk_exercises" (
  "id" VARCHAR(191) NOT NULL,
  "assessedById" VARCHAR(191) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "result" JSONB NOT NULL,

  CONSTRAINT "area_risk_exercises_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "area_risk_exercises_assessedById_fkey" FOREIGN KEY ("assessedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "area_risk_exercises_createdAt_id_idx" ON "area_risk_exercises"("createdAt", "id");

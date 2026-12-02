CREATE TABLE "missing_person_exercises" (
  "id" VARCHAR(191) NOT NULL,
  "reporterId" VARCHAR(191) NOT NULL,
  "teamId" VARCHAR(191),
  "alias" VARCHAR(80) NOT NULL,
  "area" VARCHAR(80) NOT NULL,
  "status" VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "missing_person_exercises_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "missing_person_exercises_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "missing_person_exercises_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "rescue_teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "missing_person_exercises_scope_idx" ON "missing_person_exercises"("teamId", "status");
CREATE INDEX "missing_person_exercises_reporterId_idx" ON "missing_person_exercises"("reporterId");

CREATE TABLE "missing_person_exercise_events" (
  "caseId" VARCHAR(191) NOT NULL,
  "revision" INTEGER NOT NULL,
  "actorId" VARCHAR(191) NOT NULL,
  "action" VARCHAR(32) NOT NULL,
  "exerciseReference" VARCHAR(80) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "missing_person_exercise_events_pkey" PRIMARY KEY ("caseId", "revision"),
  CONSTRAINT "missing_person_exercise_events_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "missing_person_exercises"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "missing_person_exercise_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

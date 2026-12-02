-- CreateTable
CREATE TABLE "case_delegations" (
    "id" VARCHAR(191) NOT NULL,
    "caseId" VARCHAR(191) NOT NULL,
    "duty" VARCHAR(16) NOT NULL,
    "subjectId" VARCHAR(191) NOT NULL,
    "grantorId" VARCHAR(191) NOT NULL,
    "stockId" VARCHAR(191),
    "purpose" VARCHAR(80) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "case_delegations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "case_documents" (
    "id" VARCHAR(191) NOT NULL,
    "caseId" VARCHAR(191) NOT NULL,
    "uploaderId" VARCHAR(191) NOT NULL,
    "category" VARCHAR(20) NOT NULL,
    "version" INTEGER NOT NULL,
    "digest" CHAR(64) NOT NULL,
    "envelope" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "case_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "case_custody_events" (
    "id" VARCHAR(191) NOT NULL,
    "caseId" VARCHAR(191) NOT NULL,
    "actorId" VARCHAR(191) NOT NULL,
    "action" VARCHAR(32) NOT NULL,
    "resourceId" VARCHAR(191),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "case_custody_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "case_delegations_caseId_duty_idx" ON "case_delegations"("caseId", "duty");

-- CreateIndex
CREATE UNIQUE INDEX "case_documents_caseId_category_version_key" ON "case_documents"("caseId", "category", "version");

-- CreateIndex
CREATE INDEX "case_custody_events_caseId_createdAt_idx" ON "case_custody_events"("caseId", "createdAt");

-- AddForeignKey
ALTER TABLE "case_delegations" ADD CONSTRAINT "case_delegations_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "relief_exercise_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_delegations" ADD CONSTRAINT "case_delegations_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_delegations" ADD CONSTRAINT "case_delegations_grantorId_fkey" FOREIGN KEY ("grantorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_delegations" ADD CONSTRAINT "case_delegations_stockId_fkey" FOREIGN KEY ("stockId") REFERENCES "relief_exercise_stock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_documents" ADD CONSTRAINT "case_documents_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "relief_exercise_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_documents" ADD CONSTRAINT "case_documents_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_custody_events" ADD CONSTRAINT "case_custody_events_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "relief_exercise_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_custody_events" ADD CONSTRAINT "case_custody_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

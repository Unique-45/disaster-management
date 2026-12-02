CREATE TABLE "citizen_activations" (
  "userId" VARCHAR(191) NOT NULL,
  "adminId" VARCHAR(191) NOT NULL,
  "requestId" VARCHAR(191) NOT NULL,
  "activatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "citizen_activations_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "citizen_activations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "citizen_activations_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

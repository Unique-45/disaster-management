CREATE TABLE "citizen_password_recovery" (
  "userId" VARCHAR(191) NOT NULL,
  "tokenDigest" BYTEA,
  "expiresAt" TIMESTAMPTZ(3),
  "requests" JSONB NOT NULL,

  CONSTRAINT "citizen_password_recovery_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "citizen_password_recovery_tokenDigest_len_check" CHECK ("tokenDigest" IS NULL OR octet_length("tokenDigest") = 32),
  CONSTRAINT "citizen_password_recovery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user_credentials"("userId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "citizen_password_recovery_requests_check" CHECK (jsonb_typeof("requests") = 'array' AND jsonb_array_length("requests") <= 3)
);

CREATE UNIQUE INDEX "citizen_password_recovery_tokenDigest_key" ON "citizen_password_recovery"("tokenDigest");

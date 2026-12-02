-- CreateTable
CREATE TABLE "user_credentials" (
    "userId" VARCHAR(191) NOT NULL,
    "emailAddress" VARCHAR(254) NOT NULL,
    "emailLookupKey" BYTEA NOT NULL,
    "passwordHash" VARCHAR(255),
    "emailVerifiedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_credentials_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "email_verification_challenges" (
    "userId" VARCHAR(191) NOT NULL,
    "tokenDigest" BYTEA NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "email_verification_challenges_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "email_verification_challenges_tokenDigest_len_check" CHECK (octet_length("tokenDigest") = 32)
);

-- CreateIndex
CREATE UNIQUE INDEX "user_credentials_emailLookupKey_key" ON "user_credentials"("emailLookupKey");

-- CreateIndex
CREATE UNIQUE INDEX "email_verification_challenges_tokenDigest_key" ON "email_verification_challenges"("tokenDigest");

-- AddForeignKey
ALTER TABLE "user_credentials" ADD CONSTRAINT "user_credentials_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_verification_challenges" ADD CONSTRAINT "email_verification_challenges_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user_credentials"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

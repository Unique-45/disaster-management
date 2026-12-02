ALTER TABLE "users" ADD COLUMN "recognitionAlias" VARCHAR(32);
CREATE UNIQUE INDEX "users_recognitionAlias_key" ON "users"("recognitionAlias");

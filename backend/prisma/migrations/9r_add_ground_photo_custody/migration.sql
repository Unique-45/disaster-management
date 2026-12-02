ALTER TABLE "ground_reports"
  ALTER COLUMN "observedAt" DROP NOT NULL,
  ADD COLUMN "submittedPhotoCount" INTEGER,
  ADD COLUMN "responseToId" VARCHAR(191),
  ADD COLUMN "responseToRevision" INTEGER,
  ADD CONSTRAINT "ground_reports_responseToId_fkey" FOREIGN KEY ("responseToId") REFERENCES "ground_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "ground_reports_responseToId_responseToRevision_key" ON "ground_reports"("responseToId", "responseToRevision");

CREATE TABLE "ground_report_photos" (
  "reportId" VARCHAR(191) NOT NULL,
  "position" INTEGER NOT NULL,
  "sourceFormat" VARCHAR(4) NOT NULL,
  "sourceBytes" INTEGER NOT NULL,
  "sourceWidth" INTEGER NOT NULL,
  "sourceHeight" INTEGER NOT NULL,
  "sourceSha256" CHAR(64) NOT NULL,
  "derivativeSha256" CHAR(64) NOT NULL,
  "sealedJpeg" BYTEA NOT NULL,

  CONSTRAINT "ground_report_photos_pkey" PRIMARY KEY ("reportId", "position"),
  CONSTRAINT "ground_report_photos_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "ground_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

ALTER TABLE "ground_report_reviews" ADD COLUMN "useful" BOOLEAN;

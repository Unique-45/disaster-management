ALTER TABLE ground_reports ADD COLUMN assessmentGeneration INTEGER NOT NULL DEFAULT 1;

CREATE TABLE ground_assessment_runs (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  reportId VARCHAR(191) NOT NULL,
  generation INTEGER NOT NULL,
  attempt INTEGER NOT NULL,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  outcome VARCHAR(24) NOT NULL,
  result JSON NULL,
  UNIQUE INDEX ground_assessment_runs_reportId_generation_attempt_key (reportId, generation, attempt),
  CONSTRAINT ground_assessment_runs_reportId_fkey FOREIGN KEY (reportId)
    REFERENCES ground_reports(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO ground_assessment_runs (id, reportId, generation, attempt, createdAt, outcome, result)
SELECT UUID(), id, 0, 0, COALESCE(assessmentAt, updatedAt), 'LEGACY_TEXT', assessment
FROM ground_reports WHERE assessment IS NOT NULL;

UPDATE ground_reports SET assessmentAt=NULL, assessmentAttempts=0, assessmentLeaseUntil=NULL,
  assessmentRetryAt=NULL, assessmentFailedAt=NULL WHERE submittedPhotoCount IS NOT NULL;

CREATE INDEX ground_report_photos_sourceSha256_idx ON ground_report_photos(sourceSha256);

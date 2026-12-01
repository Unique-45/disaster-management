ALTER TABLE case_custody_events
  DROP CHECK custody_one_parent,
  ADD COLUMN groundReportId VARCHAR(191) NULL,
  ADD INDEX case_custody_events_groundReportId_actorId_action_idx (groundReportId, actorId, action),
  ADD CONSTRAINT case_custody_events_groundReportId_fkey FOREIGN KEY (groundReportId)
    REFERENCES ground_reports(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT custody_one_resource_parent CHECK (
    (caseId IS NOT NULL) + (missingPersonId IS NOT NULL) + (matchId IS NOT NULL) + (groundReportId IS NOT NULL) = 1
  );

-- Append the dispatch state so the existing MySQL enum ordinals are preserved.
ALTER TABLE `rescue_assignments`
  MODIFY COLUMN `status` ENUM('UNASSIGNED','ASSIGNED','ACKNOWLEDGED','EN_ROUTE','ON_SCENE','COMPLETED','CANCELLED','UNABLE_TO_RESPOND','DISPATCHED')
  NOT NULL DEFAULT 'ASSIGNED';

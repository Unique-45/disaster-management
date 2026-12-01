CREATE TABLE area_risk_exercises (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  assessedById VARCHAR(191) NOT NULL,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  result JSON NOT NULL,
  INDEX area_risk_exercises_createdAt_id_idx (createdAt, id),
  CONSTRAINT area_risk_exercises_assessedById_fkey FOREIGN KEY (assessedById) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

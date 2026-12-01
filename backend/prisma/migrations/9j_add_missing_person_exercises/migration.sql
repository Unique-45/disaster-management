CREATE TABLE missing_person_exercises (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  reporterId VARCHAR(191) NOT NULL,
  teamId VARCHAR(191) NULL,
  alias VARCHAR(80) NOT NULL,
  area VARCHAR(80) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
  revision INT NOT NULL DEFAULT 1,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX missing_person_exercises_scope_idx (teamId, status),
  INDEX missing_person_exercises_reporterId_idx (reporterId),
  FOREIGN KEY (reporterId) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (teamId) REFERENCES rescue_teams(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE missing_person_exercise_events (
  caseId VARCHAR(191) NOT NULL,
  revision INT NOT NULL,
  actorId VARCHAR(191) NOT NULL,
  action VARCHAR(32) NOT NULL,
  exerciseReference VARCHAR(80) NOT NULL,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (caseId, revision),
  FOREIGN KEY (caseId) REFERENCES missing_person_exercises(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (actorId) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

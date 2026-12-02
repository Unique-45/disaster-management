-- AlterTable
ALTER TABLE "nearby_notifications"
    ADD COLUMN "acknowledgedAt" TIMESTAMP(3),
    ADD COLUMN "communicationId" VARCHAR(191),
    ALTER COLUMN "incidentId" DROP NOT NULL,
    ALTER COLUMN "distanceBand" DROP NOT NULL;

-- CreateTable
CREATE TABLE "communication_events" (
    "warningId" VARCHAR(191),
    "warningRevision" INTEGER,
    "id" VARCHAR(191) NOT NULL,
    "eventKey" VARCHAR(191) NOT NULL,
    "kind" VARCHAR(64) NOT NULL,
    "audience" VARCHAR(16) NOT NULL,
    "ownerId" VARCHAR(191),
    "assignmentId" VARCHAR(191),
    "synthetic" BOOLEAN NOT NULL,
    "priority" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "processedAt" TIMESTAMP(3),
    "lastUserId" VARCHAR(191),

    CONSTRAINT "communication_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_bindings" (
    "id" VARCHAR(191) NOT NULL,
    "deviceId" VARCHAR(191) NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "sessionId" VARCHAR(191) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "push_bindings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_attempts" (
    "id" VARCHAR(191) NOT NULL,
    "notificationId" VARCHAR(191) NOT NULL,
    "bindingId" VARCHAR(191) NOT NULL,
    "state" VARCHAR(24) NOT NULL DEFAULT 'QUEUED',
    "tries" INTEGER NOT NULL DEFAULT 0,
    "nextAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),

    CONSTRAINT "push_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "communication_events_eventKey_key" ON "communication_events"("eventKey");

-- CreateIndex
CREATE INDEX "communication_events_processedAt_priority_createdAt_idx" ON "communication_events"("processedAt", "priority", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "push_bindings_deviceId_key" ON "push_bindings"("deviceId");

-- CreateIndex
CREATE UNIQUE INDEX "push_bindings_tokenHash_key" ON "push_bindings"("tokenHash");

-- CreateIndex
CREATE INDEX "push_attempts_state_nextAt_idx" ON "push_attempts"("state", "nextAt");

-- CreateIndex
CREATE UNIQUE INDEX "push_attempts_notificationId_bindingId_key" ON "push_attempts"("notificationId", "bindingId");

-- CreateIndex
CREATE UNIQUE INDEX "nearby_notifications_communicationId_recipientId_key" ON "nearby_notifications"("communicationId", "recipientId");

-- AddForeignKey
ALTER TABLE "nearby_notifications" ADD CONSTRAINT "nearby_notifications_communicationId_fkey" FOREIGN KEY ("communicationId") REFERENCES "communication_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "communication_events" ADD CONSTRAINT "communication_events_warningId_warningRevision_fkey" FOREIGN KEY ("warningId", "warningRevision") REFERENCES "disaster_alert_changes"("alertId", "revision") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "communication_events" ADD CONSTRAINT "communication_events_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "rescue_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_bindings" ADD CONSTRAINT "push_bindings_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "auth_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_attempts" ADD CONSTRAINT "push_attempts_bindingId_fkey" FOREIGN KEY ("bindingId") REFERENCES "push_bindings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_attempts" ADD CONSTRAINT "push_attempts_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "nearby_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Fence queued exercise wakes at the same commit as any session revocation.
CREATE OR REPLACE FUNCTION communication_session_revoked_fn() RETURNS TRIGGER AS $$
BEGIN
  IF NEW."revokedAt" IS NOT NULL AND OLD."revokedAt" IS NULL THEN
    UPDATE "push_bindings"
    SET "revokedAt" = COALESCE("revokedAt", NEW."revokedAt")
    WHERE "sessionId" = NEW."id";

    UPDATE "push_attempts" a
    SET "state" = 'CANCELLED'
    FROM "push_bindings" b
    WHERE a."bindingId" = b."id"
      AND a."state" = 'QUEUED'
      AND b."sessionId" = NEW."id";
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "communication_session_revoked"
AFTER UPDATE ON "auth_sessions"
FOR EACH ROW
EXECUTE FUNCTION communication_session_revoked_fn();

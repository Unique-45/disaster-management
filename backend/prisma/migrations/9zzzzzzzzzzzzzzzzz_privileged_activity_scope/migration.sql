ALTER TABLE privileged_access_events
  ADD COLUMN jurisdictionKey VARCHAR(64) NULL,
  ADD INDEX priv_event_scope_time_idx (jurisdictionKey, occurredAt);

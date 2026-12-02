ALTER TABLE "auth_abuse_buckets"
  DROP CONSTRAINT "auth_abuse_buckets_events_check",
  ADD CONSTRAINT "auth_abuse_buckets_events_check" CHECK (
    jsonb_typeof("events") = 'array' AND jsonb_array_length("events") <= CASE "scope"
      WHEN 'REGISTRATION_SOURCE' THEN 10
      WHEN 'LOGIN_MAILBOX' THEN 5
      ELSE 3
    END
  );

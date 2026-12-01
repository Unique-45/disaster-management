ALTER TABLE `auth_abuse_buckets`
  DROP CHECK `auth_abuse_buckets_events_check`,
  ADD CONSTRAINT `auth_abuse_buckets_events_check` CHECK (
    JSON_TYPE(`events`) = 'ARRAY' AND JSON_LENGTH(`events`) <= CASE `scope`
      WHEN 'REGISTRATION_SOURCE' THEN 10
      WHEN 'LOGIN_MAILBOX' THEN 5
      ELSE 3
    END
  );

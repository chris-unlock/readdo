-- Explicit API grants for the tables created in 0001.
--
-- New Supabase projects no longer auto-grant table access to the API roles
-- (see auto_expose_new_tables in config.toml), so a fresh project built from
-- these migrations would return "permission denied" without this file.
--
-- Least privilege:
--   authenticated  signed-in users; row-level security limits them to their own rows
--   service_role   server-side admin access (used by tests and tooling only)
--   anon           the app never reads or writes these tables without a session

REVOKE ALL ON TABLE subscriptions, feed_entries, read_states FROM anon;

-- Platform default privileges also hand TRUNCATE, REFERENCES and TRIGGER to the
-- API roles. The app needs none of them for signed-in users.
REVOKE TRUNCATE, REFERENCES, TRIGGER
  ON TABLE subscriptions, feed_entries, read_states
  FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE subscriptions, feed_entries, read_states
  TO authenticated;

GRANT ALL
  ON TABLE subscriptions, feed_entries, read_states
  TO service_role;

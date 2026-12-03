-- Refresh state per subscription (spec 03).
--
-- last_fetched_at  last successful fetch; used to show freshness and to
--                  rate-limit repeated refreshes
-- last_error       short reader-facing message from the most recent failed
--                  fetch, cleared on the next success; null when healthy
-- last_error_at    when that failure happened
--
-- A failed refresh records the error and keeps every previously loaded entry.
-- Grants from 0002 already cover these columns (table-level privileges).
ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS last_fetched_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_error      text,
  ADD COLUMN IF NOT EXISTS last_error_at   timestamptz;

-- Existing subscriptions were fetched when they were created.
UPDATE subscriptions SET last_fetched_at = created_at WHERE last_fetched_at IS NULL;

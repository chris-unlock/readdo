-- Readdo initial schema
-- Apply via Supabase dashboard SQL editor or: supabase db push

-- Subscriptions: one row per user+feed pair
CREATE TABLE IF NOT EXISTS subscriptions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feed_url    text NOT NULL,
  title       text NOT NULL,
  site_url    text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, feed_url)
);

-- Feed entries: up to 10 per subscription at ingest time
-- raw_content   = full parsed feed entry as JSONB
-- content_readable = Readability-extracted, sanitized HTML for the reading view
CREATE TABLE IF NOT EXISTS feed_entries (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id  uuid NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL,
  entry_key        text NOT NULL,  -- guid/id/link; stable dedup key
  title            text NOT NULL,
  link             text NOT NULL,
  author           text,
  published_at     timestamptz NOT NULL,
  raw_content      jsonb,
  content_readable text,
  UNIQUE (subscription_id, entry_key)
);

-- Read states: presence = read, absence = unread
CREATE TABLE IF NOT EXISTS read_states (
  user_id   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_id  uuid NOT NULL REFERENCES feed_entries(id) ON DELETE CASCADE,
  read_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, entry_id)
);

-- Indexes for common query patterns
CREATE INDEX IF NOT EXISTS feed_entries_user_published
  ON feed_entries (user_id, published_at ASC, entry_key ASC);

CREATE INDEX IF NOT EXISTS feed_entries_subscription
  ON feed_entries (subscription_id);

CREATE INDEX IF NOT EXISTS read_states_user
  ON read_states (user_id);

-- RLS
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner access" ON subscriptions
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

ALTER TABLE feed_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner access" ON feed_entries
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

ALTER TABLE read_states ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner access" ON read_states
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Private Markdown notes (spec 02-private-notes).
-- One note per user per entry. Body is the Markdown source exactly as typed.

CREATE TABLE IF NOT EXISTS notes (
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_id   uuid NOT NULL REFERENCES feed_entries(id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 20000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, entry_id)
);

CREATE INDEX IF NOT EXISTS notes_user_updated
  ON notes (user_id, updated_at DESC, entry_id ASC);

-- API access (see 0002): signed-in users only; anon gets nothing.
REVOKE ALL ON TABLE notes FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE notes FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE notes TO authenticated;
GRANT ALL ON TABLE notes TO service_role;

ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

-- Read, update and delete: own rows only.
CREATE POLICY "owner read" ON notes FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "owner update" ON notes FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "owner delete" ON notes FOR DELETE
  USING (user_id = auth.uid());

-- Insert: own row, and only against an entry the caller can see.
-- feed_entries has its own owner policy, so this subquery matches only the
-- caller's entries.
CREATE POLICY "owner insert" ON notes FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM feed_entries e WHERE e.id = entry_id)
  );

// Shared between the server (API route, database helpers) and the note editor.
// Keep this file free of server-only imports.

/** Matches the database check: char_length(body) BETWEEN 1 AND 20000. */
export const NOTE_MAX_LENGTH = 20_000

/** Postgres counts characters (code points), not UTF-16 units like String.length. */
export function noteLength(body: string): number {
  return Array.from(body).length
}

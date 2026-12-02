// Logic for the deploy-time migration gate. The entry point is check-migrations.mjs.
import fs from 'node:fs'

/** Highest migration number among files like 0003_notes.sql, or null if none. */
export function latestLocalMigration(dir) {
  const versions = fs
    .readdirSync(dir)
    .map((name) => name.match(/^(\d+)_.*\.sql$/)?.[1])
    .filter(Boolean)
  if (versions.length === 0) return null
  return versions.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b))
}

/** Negative if a < b, zero if equal, positive if a > b. Numeric when both are digits. */
export function compareVersions(a, b) {
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) {
    const x = BigInt(a)
    const y = BigInt(b)
    return x < y ? -1 : x > y ? 1 : 0
  }
  return a < b ? -1 : a > b ? 1 : 0
}

/** Ask the database for its newest applied migration through the public RPC. */
export async function fetchRemoteVersion({ url, key, fetchImpl = fetch, timeoutMs = 10_000 }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchImpl(`${url.replace(/\/$/, '')}/rest/v1/rpc/schema_version`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: '{}',
      signal: controller.signal,
    })
    if (res.status === 404) {
      return {
        problem:
          'The database has no schema_version() function. Push migration 0004 first: supabase db push',
      }
    }
    if (!res.ok) return { problem: `Could not read the database version (HTTP ${res.status}).` }
    const version = await res.json()
    return typeof version === 'string' && version ? { version } : { problem: 'The database reported no applied migrations.' }
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'timed out' : (err?.message ?? String(err))
    return { problem: `Could not reach the database to check migrations (${reason}).` }
  } finally {
    clearTimeout(timer)
  }
}

/** Decide whether the database is new enough for this code. */
export function evaluate({ required, remote, problem }) {
  if (problem) return { ok: false, message: problem }
  if (compareVersions(remote, required) < 0) {
    return {
      ok: false,
      message: `The database is at migration ${remote} but this code needs ${required}. Run "supabase db push" first, then redeploy.`,
    }
  }
  return { ok: true, message: `Database migrations are current (database ${remote}, code needs ${required}).` }
}

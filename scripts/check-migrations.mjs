// Runs before `next build` (see the "build" script in package.json).
//
// On Vercel production builds, fails the build if the cloud database is behind
// the migrations in this repo. A failed production build never replaces the
// live deployment, so the site keeps serving the last good version.
// On preview builds it only warns, because previews share the cloud database.
// Anywhere else (a laptop, CI without VERCEL_ENV) it does nothing.
//
// Uses only the public URL and publishable key already present in the build
// environment. No service-role key or CLI token is needed.

import path from 'node:path'
import { evaluate, fetchRemoteVersion, latestLocalMigration } from './migration-check.mjs'

const vercelEnv = process.env.VERCEL_ENV
if (vercelEnv !== 'production' && vercelEnv !== 'preview') {
  console.log('[migration check] skipped: not a Vercel production or preview build.')
  process.exit(0)
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const required = latestLocalMigration(path.join(process.cwd(), 'supabase', 'migrations'))

let result
if (!required) {
  result = { ok: false, message: 'No migration files found in supabase/migrations.' }
} else if (!url || !key) {
  result = {
    ok: false,
    message: 'NEXT_PUBLIC_SUPABASE_URL or the publishable key is not set in the build environment.',
  }
} else {
  const remote = await fetchRemoteVersion({ url, key })
  result = evaluate({ required, remote: remote.version, problem: remote.problem })
}

if (result.ok) {
  console.log(`[migration check] ${result.message}`)
  process.exit(0)
}

if (vercelEnv === 'production') {
  console.error(`[migration check] FAILED: ${result.message}`)
  console.error('[migration check] The current production deployment stays live.')
  process.exit(1)
}

console.warn(`[migration check] WARNING (preview build, not blocking): ${result.message}`)
process.exit(0)

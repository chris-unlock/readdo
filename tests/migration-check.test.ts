import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  compareVersions,
  evaluate,
  fetchRemoteVersion,
  latestLocalMigration,
} from '../scripts/migration-check.mjs'

describe('compareVersions', () => {
  it('compares numbered migrations numerically', () => {
    expect(compareVersions('0003', '0004')).toBeLessThan(0)
    expect(compareVersions('0004', '0004')).toBe(0)
    expect(compareVersions('0010', '0009')).toBeGreaterThan(0)
  })

  it('compares timestamp-style versions', () => {
    expect(compareVersions('20261201120000', '20261202090000')).toBeLessThan(0)
  })
})

describe('latestLocalMigration', () => {
  let dir: string
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'readdo-migrations-'))
  })
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('returns the highest-numbered migration and ignores other files', () => {
    for (const f of ['0001_initial.sql', '0003_notes.sql', '0002_api_grants.sql', 'README.md']) {
      fs.writeFileSync(path.join(dir, f), '-- test')
    }
    expect(latestLocalMigration(dir)).toBe('0003')
  })

  it('returns null when there are no migrations', () => {
    expect(latestLocalMigration(dir)).toBeNull()
  })
})

describe('evaluate', () => {
  it('passes when the database is current or ahead', () => {
    expect(evaluate({ required: '0004', remote: '0004' }).ok).toBe(true)
    expect(evaluate({ required: '0004', remote: '0005' }).ok).toBe(true)
  })

  it('fails when the database is behind, and says what to run', () => {
    const result = evaluate({ required: '0004', remote: '0003' })
    expect(result.ok).toBe(false)
    expect(result.message).toContain('supabase db push')
  })

  it('fails when the version could not be read', () => {
    expect(evaluate({ required: '0004', problem: 'unreachable' })).toEqual({
      ok: false,
      message: 'unreachable',
    })
  })
})

describe('fetchRemoteVersion', () => {
  const json = (body: unknown, status = 200) =>
    (async () => new Response(JSON.stringify(body), { status })) as typeof fetch

  it('reads the version from the RPC and sends only the public key', async () => {
    let seen: { url: string; headers: Record<string, string> } | undefined
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen = { url, headers: init.headers as Record<string, string> }
      return new Response('"0004"', { status: 200 })
    }) as unknown as typeof fetch

    const result = await fetchRemoteVersion({ url: 'https://x.supabase.co/', key: 'pk', fetchImpl })

    expect(result).toEqual({ version: '0004' })
    expect(seen?.url).toBe('https://x.supabase.co/rest/v1/rpc/schema_version')
    expect(seen?.headers).toEqual({ apikey: 'pk', 'Content-Type': 'application/json' })
  })

  it('explains a missing function (migration 0004 not applied yet)', async () => {
    const result = await fetchRemoteVersion({ url: 'https://x', key: 'k', fetchImpl: json({}, 404) })
    expect(result.problem).toMatch(/0004/)
  })

  it('reports other HTTP errors', async () => {
    const result = await fetchRemoteVersion({ url: 'https://x', key: 'k', fetchImpl: json({}, 500) })
    expect(result.problem).toMatch(/HTTP 500/)
  })

  it('reports an empty migration history', async () => {
    const result = await fetchRemoteVersion({ url: 'https://x', key: 'k', fetchImpl: json(null) })
    expect(result.problem).toBeDefined()
  })

  it('reports a network failure instead of throwing', async () => {
    const fetchImpl = (async () => {
      throw new Error('getaddrinfo ENOTFOUND')
    }) as unknown as typeof fetch
    const result = await fetchRemoteVersion({ url: 'https://x', key: 'k', fetchImpl })
    expect(result.problem).toMatch(/Could not reach/)
  })
})

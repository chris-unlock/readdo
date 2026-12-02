import { beforeEach, describe, expect, it, vi } from 'vitest'

// ─── Fake Supabase client ────────────────────────────────────────────────────
// Records every write so tests can assert both what was written and that
// nothing was written when it should not have been.

type Write =
  | { op: 'upsert'; table: string; payload: Record<string, unknown>; options: unknown }
  | { op: 'delete'; table: string; filters: Record<string, unknown> }

type Scenario = {
  user: { id: string } | null
  entryVisible: boolean
  entryError: { code: string } | null
  note: { body: string; updated_at: string } | null
}

const ENTRY_ID = '11111111-1111-4111-8111-111111111111'
const SESSION_USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

let scenario: Scenario
let writes: Write[]

function fakeClient() {
  return {
    auth: { getUser: async () => ({ data: { user: scenario.user } }) },
    from(table: string) {
      const filters: Record<string, unknown> = {}
      let op: 'select' | 'delete' = 'select'
      const builder = {
        select: () => builder,
        eq: (col: string, val: unknown) => {
          filters[col] = val
          return builder
        },
        delete: () => {
          op = 'delete'
          return builder
        },
        maybeSingle: async () => {
          if (table === 'feed_entries') {
            if (scenario.entryError) return { data: null, error: scenario.entryError }
            return { data: scenario.entryVisible ? { id: ENTRY_ID } : null, error: null }
          }
          return { data: scenario.note, error: null }
        },
        upsert: async (payload: Record<string, unknown>, options: unknown) => {
          writes.push({ op: 'upsert', table, payload, options })
          return { error: null }
        },
        // `await supabase.from(t).delete().eq().eq()` resolves through this
        then: (resolve: (v: { error: null }) => void) => {
          if (op === 'delete') writes.push({ op: 'delete', table, filters: { ...filters } })
          resolve({ error: null })
        },
      }
      return builder
    },
  }
}

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient() }))

import { DELETE, GET, PUT } from '@/app/api/entries/[id]/note/route'

function firstUpsert() {
  const write = writes.find((w) => w.op === 'upsert')
  if (!write || write.op !== 'upsert') throw new Error('expected an upsert write')
  return write
}

const ctx = (id = ENTRY_ID) => ({ params: Promise.resolve({ id }) })
const put = (payload: unknown, id?: string) =>
  PUT(
    new Request('http://localhost/api/entries/x/note', {
      method: 'PUT',
      body: typeof payload === 'string' ? payload : JSON.stringify(payload),
    }),
    ctx(id)
  )
const get = (id?: string) => GET(new Request('http://localhost'), ctx(id))
const del = (id?: string) => DELETE(new Request('http://localhost'), ctx(id))

beforeEach(() => {
  writes = []
  scenario = {
    user: { id: SESSION_USER },
    entryVisible: true,
    entryError: null,
    note: null,
  }
})

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('no session', () => {
  beforeEach(() => {
    scenario.user = null
  })

  it('GET, PUT and DELETE return 401 and write nothing', async () => {
    expect((await get()).status).toBe(401)
    expect((await put({ body: 'x' })).status).toBe(401)
    expect((await del()).status).toBe(401)
    expect(writes).toEqual([])
  })
})

describe('entry the caller cannot see (another user, or missing)', () => {
  beforeEach(() => {
    scenario.entryVisible = false
  })

  it('returns 404 for every method and writes nothing', async () => {
    expect((await get()).status).toBe(404)
    expect((await put({ body: 'hello' })).status).toBe(404)
    expect((await put({ body: '   ' })).status).toBe(404) // not even a delete
    expect((await del()).status).toBe(404)
    expect(writes).toEqual([])
  })

  it('gives a body that does not reveal whether the entry exists', async () => {
    const res = await get()
    expect(await res.json()).toEqual({ error: 'Not found' })
  })
})

describe('malformed entry id', () => {
  it('treats an invalid uuid as 404, not a server error', async () => {
    scenario.entryError = { code: '22P02' }
    expect((await get('not-a-uuid')).status).toBe(404)
    expect(writes).toEqual([])
  })

  it('reports a real database failure as 500', async () => {
    scenario.entryError = { code: 'XX000' }
    expect((await get()).status).toBe(500)
  })
})

describe('GET', () => {
  it('returns { note: null } when the entry has no note', async () => {
    const res = await get()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ note: null })
  })

  it('returns the note body and timestamp', async () => {
    scenario.note = { body: '# Title', updated_at: '2026-12-01T10:00:00.000Z' }
    expect(await (await get()).json()).toEqual({
      note: { body: '# Title', updatedAt: '2026-12-01T10:00:00.000Z' },
    })
  })
})

describe('PUT', () => {
  it('stores the body exactly as sent, including whitespace and CRLF', async () => {
    const body = '  line one\r\n\r\n  line two  \r\n'
    const res = await put({ body })

    expect(res.status).toBe(200)
    expect(writes).toHaveLength(1)
    expect(writes[0]).toMatchObject({ op: 'upsert', table: 'notes' })
    expect(firstUpsert().payload.body).toBe(body)
    expect((await res.json()).note.body).toBe(body)
  })

  it('takes the owner and entry from the session and URL, never from the body', async () => {
    await put({ body: 'x', user_id: 'attacker-id', entry_id: 'other-entry' })

    const write = firstUpsert()
    expect(write.payload.user_id).toBe(SESSION_USER)
    expect(write.payload.entry_id).toBe(ENTRY_ID)
    expect(write.options).toEqual({ onConflict: 'user_id,entry_id' })
  })

  it('never sends created_at, so editing keeps the original creation time', async () => {
    await put({ body: 'edit' })
    expect(firstUpsert().payload).not.toHaveProperty('created_at')
  })

  it('deletes the note when the body is only whitespace', async () => {
    const res = await put({ body: ' \n\t  ' })

    expect(await res.json()).toEqual({ note: null })
    expect(writes).toEqual([
      { op: 'delete', table: 'notes', filters: { user_id: SESSION_USER, entry_id: ENTRY_ID } },
    ])
  })

  it('deletes the note when the body is empty', async () => {
    await put({ body: '' })
    expect(writes.map((w) => w.op)).toEqual(['delete'])
  })

  it('rejects more than 20,000 characters with 400 and writes nothing', async () => {
    const res = await put({ body: 'a'.repeat(20_001) })

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/20,000/)
    expect(writes).toEqual([])
  })

  it('accepts exactly 20,000 characters', async () => {
    expect((await put({ body: 'a'.repeat(20_000) })).status).toBe(200)
    expect(writes).toHaveLength(1)
  })

  it('counts characters like the database does, so emoji are not double-counted', async () => {
    // 20,000 emoji = 40,000 UTF-16 units but 20,000 characters
    expect((await put({ body: '😀'.repeat(20_000) })).status).toBe(200)
    expect((await put({ body: '😀'.repeat(20_001) })).status).toBe(400)
  })

  it('rejects null characters, which Postgres cannot store', async () => {
    const res = await put({ body: 'before\u0000after' })
    expect(res.status).toBe(400)
    expect(writes).toEqual([])
  })

  it('rejects a body that is not a string', async () => {
    for (const bad of [{ body: 42 }, { body: null }, { body: ['a'] }, {}]) {
      expect((await put(bad)).status).toBe(400)
    }
    expect(writes).toEqual([])
  })

  it('rejects invalid JSON', async () => {
    expect((await put('{not json')).status).toBe(400)
    expect(writes).toEqual([])
  })
})

describe('DELETE', () => {
  it('deletes only the caller’s note for this entry', async () => {
    const res = await del()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ note: null })
    expect(writes).toEqual([
      { op: 'delete', table: 'notes', filters: { user_id: SESSION_USER, entry_id: ENTRY_ID } },
    ])
  })

  it('succeeds when there was no note to delete', async () => {
    scenario.note = null
    expect((await del()).status).toBe(200)
  })
})

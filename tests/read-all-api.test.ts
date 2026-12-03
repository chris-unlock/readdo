import { beforeEach, describe, expect, it, vi } from 'vitest'

// Unsafe input to POST /api/entries/read-all is rejected before any database
// access. Ownership against a real database is in tests/read-all-db.test.ts.

const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  tablesTouched: [] as string[],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from(table: string) {
      state.tablesTouched.push(table)
      throw new Error('database must not be reached')
    },
  }),
}))

import { POST } from '@/app/api/entries/read-all/route'

const ID = '11111111-1111-4111-8111-111111111111'
const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/entries/read-all', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  )

beforeEach(() => {
  state.user = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }
  state.tablesTouched = []
})

describe('POST /api/entries/read-all input', () => {
  it('signed-out requests get 401', async () => {
    state.user = null
    expect((await post({ entryIds: [ID] })).status).toBe(401)
    expect(state.tablesTouched).toEqual([])
  })

  it.each([
    ['malformed JSON', '{'],
    ['an array body', [ID]],
    ['no target', {}],
    ['both targets', { entryIds: [ID], subscriptionId: ID }],
    ['empty entryIds', { entryIds: [] }],
    ['non-id entryIds', { entryIds: [ID, "x') or true --"] }],
    ['entryIds not an array', { entryIds: ID }],
    ['more than 500 ids', { entryIds: Array.from({ length: 501 }, () => ID) }],
    ['non-id subscriptionId', { subscriptionId: 42 }],
  ])('rejects %s with 400 and no database access', async (_label, body) => {
    expect((await post(body)).status).toBe(400)
    expect(state.tablesTouched).toEqual([])
  })
})

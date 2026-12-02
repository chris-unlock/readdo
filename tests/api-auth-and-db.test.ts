import { beforeEach, describe, expect, it, vi } from 'vitest'

// Route handlers read the session through createClient(); simulate "no session".
const getUser = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser } }),
}))

import { GET as getSubscriptions, POST as postSubscription } from '@/app/api/subscriptions/route'
import { DELETE as deleteSubscription } from '@/app/api/subscriptions/[id]/route'
import { GET as getEntries } from '@/app/api/entries/route'
import { POST as markRead, DELETE as markUnread } from '@/app/api/entries/[id]/read/route'
import { insertEntries } from '@/lib/db'

const params = { params: Promise.resolve({ id: 'some-id' }) }

describe('API routes reject requests without a session', () => {
  beforeEach(() => {
    getUser.mockResolvedValue({ data: { user: null } })
  })

  it('GET /api/subscriptions -> 401', async () => {
    expect((await getSubscriptions()).status).toBe(401)
  })

  it('POST /api/subscriptions -> 401', async () => {
    const req = new Request('http://localhost/api/subscriptions', {
      method: 'POST',
      body: JSON.stringify({ url: 'https://example.com/feed' }),
    })
    // NextRequest is a Request superset; the handler only uses json()
    expect((await postSubscription(req as never)).status).toBe(401)
  })

  it('DELETE /api/subscriptions/[id] -> 401', async () => {
    expect((await deleteSubscription(new Request('http://localhost'), params)).status).toBe(401)
  })

  it('GET /api/entries -> 401', async () => {
    const req = { nextUrl: new URL('http://localhost/api/entries') }
    expect((await getEntries(req as never)).status).toBe(401)
  })

  it('POST and DELETE /api/entries/[id]/read -> 401', async () => {
    expect((await markRead(new Request('http://localhost'), params)).status).toBe(401)
    expect((await markUnread(new Request('http://localhost'), params)).status).toBe(401)
  })
})

describe('insertEntries', () => {
  it('ignores duplicates so re-ingesting a feed cannot reset or replace existing entries', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null })
    const supabase = { from: vi.fn().mockReturnValue({ upsert }) }

    await insertEntries(supabase as never, [
      {
        subscription_id: 's1',
        user_id: 'u1',
        entry_key: 'k1',
        title: 'T',
        link: 'https://example.com/1',
        published_at: new Date().toISOString(),
      },
    ])

    expect(supabase.from).toHaveBeenCalledWith('feed_entries')
    expect(upsert).toHaveBeenCalledWith(expect.any(Array), {
      onConflict: 'subscription_id,entry_key',
      ignoreDuplicates: true,
    })
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

// The feed is "fetched" by a stub; this file checks only the duplicate rule.
vi.mock('@/lib/feed/discover', () => ({
  resolveFeed: vi.fn(async (input: string) => ({ feedUrl: input, xml: '<rss/>' })),
}))
vi.mock('@/lib/feed/ingest', () => ({
  prepareFeed: () => ({ title: 'T', siteUrl: null, toRows: () => [] }),
}))

import { subscribeToFeed } from '@/lib/feed/subscribe'

function fakeSupabase(existing: string[]) {
  const insert = vi.fn(() => ({
    select: () => ({ single: async () => ({ data: { id: 'new-sub' }, error: null }) }),
  }))
  const client = {
    from: () => ({
      select: async () => ({ data: existing.map((feed_url) => ({ feed_url })), error: null }),
      insert,
    }),
  }
  return { client: client as never, insert }
}

describe('subscribeToFeed duplicate check', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    ['https://example.com', 'https://example.com/'],
    ['https://Example.com/feed#top', 'https://example.com/feed'],
  ])('treats %s as the stored %s and writes nothing', async (input, stored) => {
    const { client, insert } = fakeSupabase([stored])
    const out = await subscribeToFeed(client, 'user-1', input, { discover: false })
    expect(out).toMatchObject({ ok: false, status: 409 })
    expect(insert).not.toHaveBeenCalled()
  })

  it('stores the canonical URL for a new feed', async () => {
    const { client, insert } = fakeSupabase([])
    const out = await subscribeToFeed(client, 'user-1', 'https://Example.com/feed#x', { discover: false })
    expect(out.ok).toBe(true)
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ feed_url: 'https://example.com/feed' }))
  })
})

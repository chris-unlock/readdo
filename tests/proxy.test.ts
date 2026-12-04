import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { getRedirectUrl, unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'

// The proxy refreshes the Supabase session; simulate signed-in / signed-out.
const getUser = vi.fn()
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getUser } }),
}))

import { config, proxy } from '@/proxy'

const BASE = 'https://readdo.test'
const INSTALL_URLS = [
  '/manifest.webmanifest',
  '/icon/192',
  '/icon/512',
  '/apple-icon',
  '/apple-icon?abc123',
  '/opengraph-image',
  '/opengraph-image?abc123',
]

const signedOut = () => getUser.mockResolvedValue({ data: { user: null } })
const signedIn = () => getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })

beforeEach(() => {
  getUser.mockReset()
})

describe('proxy matcher', () => {
  it.each(INSTALL_URLS)('does not run for %s', (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false)
  })

  it.each(['/', '/read', '/subscriptions', '/entries/abc', '/login', '/iconography', '/icon/a/b'])(
    'still runs for %s',
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true)
    }
  )
})

describe('proxy redirects', () => {
  it.each(INSTALL_URLS)('lets a signed-out request to %s through', async (url) => {
    signedOut()
    const res = await proxy(new NextRequest(BASE + url))
    expect(getRedirectUrl(res)).toBeNull()
  })

  it.each(['/', '/read', '/iconography'])('sends a signed-out request to %s to /login', async (url) => {
    signedOut()
    const res = await proxy(new NextRequest(BASE + url))
    expect(getRedirectUrl(res)).toBe(`${BASE}/login`)
  })

  // API handlers return 401 JSON; a redirect would hand clients the login page HTML.
  it.each(['/api/refresh', '/api/opml', '/api/entries/read-all'])(
    'does not redirect a signed-out API request to %s',
    async (url) => {
      signedOut()
      const res = await proxy(new NextRequest(BASE + url, { method: 'POST' }))
      expect(getRedirectUrl(res)).toBeNull()
    }
  )

  it('lets a signed-out request to /login through', async () => {
    signedOut()
    const res = await proxy(new NextRequest(`${BASE}/login`))
    expect(getRedirectUrl(res)).toBeNull()
  })

  it.each([signedOut, signedIn])('lets a request to /about through (%#: signed out, signed in)', async (session) => {
    session()
    const res = await proxy(new NextRequest(`${BASE}/about`))
    expect(getRedirectUrl(res)).toBeNull()
  })

  it('still protects paths that only start with /about', async () => {
    signedOut()
    const res = await proxy(new NextRequest(`${BASE}/aboutx`))
    expect(getRedirectUrl(res)).toBe(`${BASE}/login`)
  })

  it('sends a signed-in request to /login to /', async () => {
    signedIn()
    const res = await proxy(new NextRequest(`${BASE}/login`))
    expect(getRedirectUrl(res)).toBe(`${BASE}/`)
  })
})

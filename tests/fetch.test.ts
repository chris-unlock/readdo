import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchFeedXml, fetchUrl, FetchBlockedError, FetchSizeLimitError } from '@/lib/feed/fetch'

// A public IP literal: skips DNS, so tests never touch the network.
const PUBLIC_URL = 'http://93.184.216.34/feed'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchFeedXml: blocked destinations', () => {
  it.each([
    ['private 192.168/16', 'http://192.168.1.1/feed'],
    ['private 10/8', 'http://10.0.0.5/feed'],
    ['private 172.16/12', 'http://172.16.0.1/feed'],
    ['loopback', 'http://127.0.0.1/feed'],
    ['cloud metadata', 'http://169.254.169.254/latest/meta-data'],
    ['IPv6 loopback', 'http://[::1]/feed'],
    ['IPv4-mapped IPv6 loopback', 'http://[::ffff:7f00:1]/feed'],
    ['IPv6 unique local', 'http://[fd00::1]/feed'],
    ['hex-encoded loopback', 'http://0x7f.1/feed'],
    ['localhost by name', 'http://localhost/feed'],
  ])('rejects %s before any request is made', async (_label, url) => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    await expect(fetchFeedXml(url)).rejects.toBeInstanceOf(FetchBlockedError)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it.each(['ftp://example.com/feed', 'file:///etc/passwd', 'javascript:alert(1)'])(
    'rejects non-HTTP(S) scheme %s',
    async (url) => {
      await expect(fetchFeedXml(url)).rejects.toBeInstanceOf(FetchBlockedError)
    }
  )

  it('rejects a redirect that points at an internal address', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data' },
      })
    )
    vi.stubGlobal('fetch', fetchSpy)

    await expect(fetchFeedXml(PUBLIC_URL)).rejects.toBeInstanceOf(FetchBlockedError)
    expect(fetchSpy).toHaveBeenCalledTimes(1) // the internal hop was never fetched
  })

  it('stops following redirect loops', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        async () =>
          new Response(null, { status: 302, headers: { location: PUBLIC_URL } })
      )
    )

    await expect(fetchFeedXml(PUBLIC_URL)).rejects.toThrow(/too many times/i)
  })
})

describe('fetchFeedXml: limits and success', () => {
  it('aborts when the body exceeds 5 MB', async () => {
    const chunk = new Uint8Array(1024 * 1024).fill(97)
    let sent = 0
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ < 8) controller.enqueue(chunk)
        else controller.close()
      },
    })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200 })))

    await expect(fetchFeedXml(PUBLIC_URL)).rejects.toBeInstanceOf(FetchSizeLimitError)
  })

  it('returns the body of a normal response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<rss></rss>', { status: 200 }))
    )

    await expect(fetchFeedXml(PUBLIC_URL)).resolves.toBe('<rss></rss>')
  })

  it('reports a non-2xx status in plain language', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 404 })))

    await expect(fetchFeedXml(PUBLIC_URL)).rejects.toThrow(/404/)
  })
})

describe('fetchUrl: body, content type and final URL', () => {
  it('reports the final URL after redirects and the content type', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, { status: 301, headers: { location: '/blog/' } })
      )
      .mockResolvedValueOnce(
        new Response('<html></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        })
      )
    vi.stubGlobal('fetch', fetchSpy)
    await expect(fetchUrl(PUBLIC_URL)).resolves.toEqual({
      body: '<html></html>',
      contentType: 'text/html; charset=utf-8',
      finalUrl: 'http://93.184.216.34/blog/',
    })
  })

  it('validates redirect hops like fetchFeedXml', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(null, { status: 302, headers: { location: 'http://[::1]/' } })
    )
    vi.stubGlobal('fetch', fetchSpy)
    await expect(fetchUrl(PUBLIC_URL)).rejects.toBeInstanceOf(FetchBlockedError)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('stops when the caller signal is already aborted', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    await expect(
      fetchUrl(PUBLIC_URL, { signal: AbortSignal.abort() })
    ).rejects.toThrow(/timed out/)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
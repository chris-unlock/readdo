/* eslint-disable @typescript-eslint/no-explicit-any */
import 'server-only'
import dns from 'node:dns/promises'
import net from 'node:net'

export class FetchBlockedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FetchBlockedError'
  }
}

export class FetchSizeLimitError extends Error {
  constructor() {
    super('Feed response exceeds the 5 MB size limit')
    this.name = 'FetchSizeLimitError'
  }
}

const SIZE_LIMIT = 5 * 1024 * 1024 // 5 MB
const TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 5

function isBlockedIPv4(ip: string): boolean {
  const [a, b, c] = ip.split('.').map(Number)
  return (
    a === 0 || // "this" network
    a === 10 || // RFC 1918
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) || // RFC 1918
    (a === 192 && b === 168) || // RFC 1918
    (a === 192 && b === 0 && c === 0) || // IETF protocol assignments
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    a >= 224 // multicast, reserved, broadcast
  )
}

function isBlockedIPv6(ip: string): boolean {
  const addr = ip.toLowerCase()
  if (addr === '::' || addr === '::1') return true

  // IPv4-mapped, dotted form (::ffff:127.0.0.1) and hex form (::ffff:7f00:1)
  const dotted = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (dotted) return isBlockedIPv4(dotted[1])
  const hex = addr.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
  if (hex) {
    const hi = parseInt(hex[1], 16)
    const lo = parseInt(hex[2], 16)
    return isBlockedIPv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`)
  }

  return (
    /^fe[89ab]/.test(addr) || // fe80::/10 link-local
    /^f[cd]/.test(addr) || // fc00::/7 unique local
    addr.startsWith('ff') || // multicast
    addr.startsWith('64:ff9b:') // NAT64
  )
}

function isBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) return isBlockedIPv4(ip)
  if (net.isIPv6(ip)) return isBlockedIPv6(ip)
  return true // not a valid IP: refuse rather than guess
}

/**
 * Reject hosts that are, or resolve to, private/internal addresses.
 * IP literals are checked directly; names are resolved with the same
 * resolver fetch uses (dns.lookup), and every returned address must be public.
 */
async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, '') // strip IPv6 brackets

  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      throw new FetchBlockedError(
        `Feed URL points to a private/internal address (${host})`
      )
    }
    return
  }

  let addresses: { address: string }[]
  try {
    addresses = await dns.lookup(host, { all: true })
  } catch {
    // Unresolvable name: let fetch surface a friendly network error
    return
  }

  for (const { address } of addresses) {
    if (isBlockedIp(address)) {
      throw new FetchBlockedError(
        `Feed URL resolves to a private/internal address (${address})`
      )
    }
  }
}

function parseFeedUrl(raw: string): URL {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new FetchBlockedError(`Invalid URL: ${raw}`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new FetchBlockedError(
      `Only HTTP and HTTPS feed URLs are allowed (got ${parsed.protocol})`
    )
  }
  return parsed
}

function describeNetworkError(err: any): string {
  const code: string | undefined = err?.cause?.code ?? err?.code
  switch (code) {
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return "We couldn't find that website. Check the address and try again."
    case 'ECONNREFUSED':
    case 'ECONNRESET':
      return 'That server refused the connection. Try again later or check the address.'
    case 'ETIMEDOUT':
    case 'UND_ERR_CONNECT_TIMEOUT':
      return 'That server took too long to respond. Try again later.'
    default:
      if (code?.startsWith('ERR_TLS') || code?.includes('CERT')) {
        return "That site's security certificate could not be verified."
      }
      return "We couldn't reach that feed. Check the address and try again."
  }
}

export type FetchedResource = {
  /** Response body decoded as UTF-8. */
  body: string
  /** The Content-Type header of the final response, or null if absent. */
  contentType: string | null
  /** The URL that produced the body, after following redirects. */
  finalUrl: string
}

export type FetchOptions = {
  /** Per-request time limit, capped at the default 10 s. */
  timeoutMs?: number
  /** Aborts the request early, e.g. when a caller's overall budget runs out. */
  signal?: AbortSignal
}

/**
 * Fetch a URL under the safe fetch policy: HTTP(S) only, every redirect hop
 * checked against private/internal addresses before it is requested, at most
 * MAX_REDIRECTS hops, a 5 MB body cap, and a time limit covering the body.
 */
export async function fetchUrl(
  url: string,
  opts: FetchOptions = {}
): Promise<FetchedResource> {
  const timeoutMs = Math.min(opts.timeoutMs ?? TIMEOUT_MS, TIMEOUT_MS)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  const signal = opts.signal
    ? AbortSignal.any([controller.signal, opts.signal])
    : controller.signal
  const timedOut = () =>
    new Error(`Feed request timed out after ${Math.ceil(timeoutMs / 1000)}s`)

  try {
    if (signal.aborted) throw timedOut()

    // Follow redirects by hand so every hop is validated before it is fetched
    let current = parseFeedUrl(url)
    let response: Response | null = null

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicHost(current.hostname)
      if (signal.aborted) throw timedOut()

      try {
        response = await fetch(current, {
          signal,
          headers: { 'User-Agent': 'Readdo/1.0 feed reader' },
          redirect: 'manual',
        })
      } catch (err: any) {
        if (err?.name === 'AbortError' || signal.aborted) throw timedOut()
        throw new Error(describeNetworkError(err))
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location')
        await response.body?.cancel()
        if (!location) throw new Error('Feed redirected without a destination')
        if (hop === MAX_REDIRECTS) throw new Error('Feed redirected too many times')
        current = parseFeedUrl(new URL(location, current).toString())
        continue
      }
      break
    }

    if (!response) throw new Error('Feed request failed')

    if (!response.ok) {
      throw new Error(
        // HTTP/2 responses carry no status text, so don't leave a trailing space.
        `Feed server returned ${response.status} ${response.statusText}`.trim()
      )
    }

    // Stream with size cap (timeout stays armed while the body downloads)
    const reader = response.body?.getReader()
    if (!reader) throw new Error('Feed response had no body')

    const chunks: Uint8Array[] = []
    let total = 0

    while (true) {
      let chunk: ReadableStreamReadResult<Uint8Array>
      try {
        chunk = await reader.read()
      } catch (err: any) {
        if (err?.name === 'AbortError' || signal.aborted) throw timedOut()
        throw new Error(describeNetworkError(err))
      }
      if (chunk.done) break
      if (chunk.value) {
        total += chunk.value.byteLength
        if (total > SIZE_LIMIT) {
          reader.cancel()
          throw new FetchSizeLimitError()
        }
        chunks.push(chunk.value)
      }
    }

    const buffer = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      buffer.set(chunk, offset)
      offset += chunk.byteLength
    }

    return {
      body: new TextDecoder().decode(buffer),
      contentType: response.headers.get('content-type'),
      finalUrl: current.toString(),
    }
  } finally {
    clearTimeout(timeout)
  }
}

/** Fetch a feed document under the safe fetch policy and return its text. */
export async function fetchFeedXml(url: string): Promise<string> {
  const { body } = await fetchUrl(url)
  return body
}

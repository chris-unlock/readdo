/* eslint-disable @typescript-eslint/no-explicit-any */
import 'server-only'
import dns from 'node:dns/promises'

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

// RFC 1918, loopback, link-local IPv4 ranges
const BLOCKED_IPV4 = [
  /^10\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^127\./,
  /^169\.254\./,
  /^0\./,
]

// Loopback + link-local IPv6
const BLOCKED_IPV6 = [/^::1$/, /^fe80:/i, /^fc/i, /^fd/i]

function isPrivateIPv4(ip: string): boolean {
  return BLOCKED_IPV4.some((re) => re.test(ip))
}

function isPrivateIPv6(ip: string): boolean {
  return BLOCKED_IPV6.some((re) => re.test(ip))
}

async function checkHostSafe(hostname: string): Promise<void> {
  try {
    const v4 = await dns.resolve4(hostname).catch(() => [])
    for (const ip of v4) {
      if (isPrivateIPv4(ip)) {
        throw new FetchBlockedError(
          `Feed URL resolves to a private/internal address (${ip})`
        )
      }
    }

    const v6 = await dns.resolve6(hostname).catch(() => [])
    for (const ip of v6) {
      if (isPrivateIPv6(ip)) {
        throw new FetchBlockedError(
          `Feed URL resolves to a private/internal address (${ip})`
        )
      }
    }
  } catch (err) {
    if (err instanceof FetchBlockedError) throw err
    // DNS lookup failures are not blocked — let fetch surface the network error
  }
}

export async function fetchFeedXml(url: string): Promise<string> {
  // 1. Validate scheme
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new FetchBlockedError(`Invalid URL: ${url}`)
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new FetchBlockedError(
      `Only HTTP and HTTPS feed URLs are allowed (got ${parsed.protocol})`
    )
  }

  // 2. DNS safety check before fetching
  await checkHostSafe(parsed.hostname)

  // 3. Fetch with timeout and size cap
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS)

  let response: Response
  try {
    response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Readdo/1.0 feed reader' },
      redirect: 'follow',
    })
  } catch (err: any) {
    clearTimeout(timeout)
    if (err?.name === 'AbortError') {
      throw new Error(`Feed request timed out after ${TIMEOUT_MS / 1000}s`)
    }
    throw new Error(`Could not reach feed: ${err?.message ?? String(err)}`)
  }
  clearTimeout(timeout)

  if (!response.ok) {
    throw new Error(
      `Feed server returned ${response.status} ${response.statusText}`
    )
  }

  // 4. Stream with size cap
  const reader = response.body?.getReader()
  if (!reader) throw new Error('Feed response had no body')

  const chunks: Uint8Array[] = []
  let total = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      total += value.byteLength
      if (total > SIZE_LIMIT) {
        reader.cancel()
        throw new FetchSizeLimitError()
      }
      chunks.push(value)
    }
  }

  const buffer = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    buffer.set(chunk, offset)
    offset += chunk.byteLength
  }

  return new TextDecoder().decode(buffer)
}

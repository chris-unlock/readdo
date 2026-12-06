import { beforeEach, describe, expect, it, vi } from 'vitest'

// redirect() throws in Next; mirror that so code after it never runs.
class Redirect extends Error {
  constructor(public url: string) {
    super(`redirect ${url}`)
  }
}
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Redirect(url)
  },
}))

const verifyOtp = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { verifyOtp } }),
}))

import { confirmSignIn } from '@/app/auth/confirm/actions'
import { loginErrorMessage, parseConfirmParams } from '@/lib/auth-confirm'

const HASH = 'pkce_0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5'

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [k, v] of Object.entries(fields)) data.set(k, v)
  return data
}

async function redirectOf(promise: Promise<unknown>) {
  try {
    await promise
  } catch (e) {
    if (e instanceof Redirect) return e.url
    throw e
  }
  throw new Error('expected a redirect')
}

beforeEach(() => {
  verifyOtp.mockReset()
  vi.restoreAllMocks()
})

describe('parseConfirmParams', () => {
  it('accepts a token hash with type=email', () => {
    expect(parseConfirmParams(HASH, 'email')).toEqual({ tokenHash: HASH })
  })

  it.each([
    ['missing hash', undefined, 'email'],
    ['empty hash', '', 'email'],
    ['array hash', [HASH, HASH], 'email'],
    ['hash with a URL in it', 'abc&redirect_to=https://evil.test', 'email'],
    ['oversized hash', 'a'.repeat(513), 'email'],
    ['other type', HASH, 'recovery'],
    ['missing type', HASH, undefined],
  ])('rejects %s', (_label, hash, type) => {
    expect(parseConfirmParams(hash, type)).toBeNull()
  })
})

describe('confirmSignIn', () => {
  it('verifies the token hash and goes to the queue', async () => {
    verifyOtp.mockResolvedValue({ error: null })
    expect(await redirectOf(confirmSignIn(form({ token_hash: HASH, type: 'email' })))).toBe('/')
    expect(verifyOtp).toHaveBeenCalledWith({ type: 'email', token_hash: HASH })
  })

  it('never calls the auth server for a malformed link', async () => {
    expect(await redirectOf(confirmSignIn(form({ token_hash: 'x y', type: 'email' })))).toBe('/login?error=link')
    expect(await redirectOf(confirmSignIn(form({ token_hash: HASH, type: 'invite' })))).toBe('/login?error=link')
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('sends a spent or expired link to the sign-in page and logs no token', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    verifyOtp.mockResolvedValue({ error: { code: 'otp_expired', status: 403, message: 'expired' } })

    expect(await redirectOf(confirmSignIn(form({ token_hash: HASH, type: 'email' })))).toBe('/login?error=expired')
    expect(JSON.stringify(log.mock.calls)).not.toContain(HASH)
    expect(JSON.stringify(log.mock.calls)).toContain('otp_expired')
  })

  it('treats other failures as a broken link', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    verifyOtp.mockResolvedValue({ error: { code: 'unexpected_failure', status: 500, message: 'x' } })
    expect(await redirectOf(confirmSignIn(form({ token_hash: HASH, type: 'email' })))).toBe('/login?error=link')
  })
})

describe('loginErrorMessage', () => {
  it('explains expired links', () => {
    expect(loginErrorMessage('expired')).toMatch(/expired or was already used/)
  })

  it('handles the old ?error=auth value', () => {
    expect(loginErrorMessage('auth')).toBe(loginErrorMessage('link'))
  })

  it('ignores unknown values instead of echoing them', () => {
    expect(loginErrorMessage('<script>')).toBeNull()
    expect(loginErrorMessage(undefined)).toBeNull()
  })
})

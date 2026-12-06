// Inputs for the sign-in confirm page (/auth/confirm) and the messages the
// sign-in page shows when a link fails. Kept free of Next and Supabase imports
// so it can be tested directly.

// Supabase token hashes are hex, optionally prefixed "pkce_". Anything else is
// not ours, and is rejected before it reaches the auth server.
const TOKEN_HASH = /^[A-Za-z0-9_-]{1,512}$/

export function parseConfirmParams(tokenHash: unknown, type: unknown): { tokenHash: string } | null {
  if (typeof tokenHash !== 'string' || !TOKEN_HASH.test(tokenHash)) return null
  // The email template only sends type=email (covers sign-in and first sign-up).
  if (type !== 'email') return null
  return { tokenHash }
}

// Values for /login?error=…
export type LoginError = 'expired' | 'link'

export function loginErrorFor(code: string | undefined): LoginError {
  return code === 'otp_expired' ? 'expired' : 'link'
}

const MESSAGES: Record<LoginError, string> = {
  expired: 'That sign-in link has expired or was already used. Enter your email to get a new one.',
  link: 'That sign-in link didn\u2019t work. Enter your email to get a new one.',
}

// `auth` is what /auth/callback sent before this change; treat it like `link`.
export function loginErrorMessage(param: string | string[] | undefined): string | null {
  const value = Array.isArray(param) ? param[0] : param
  if (value === 'expired') return MESSAGES.expired
  if (value === 'link' || value === 'auth') return MESSAGES.link
  return null
}

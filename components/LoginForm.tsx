'use client'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

const BUTTON =
  'btn btn-primary focus-ring w-full border-link bg-[color-mix(in_srgb,var(--link)_10%,var(--paper))] text-link hover:bg-[color-mix(in_srgb,var(--link)_18%,var(--paper))]'

export function LoginForm({ initialError = null }: { initialError?: string | null }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(initialError)
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        // Bare origin: the email template adds /auth/confirm. Lets a preview's
        // email link back to that preview instead of production.
        emailRedirectTo: window.location.origin,
      },
    })

    setLoading(false)

    if (error) {
      setError(error.message)
      return
    }

    setSubmitted(true)
  }

  // The code from the email works on any device and in any browser, and a mail
  // app opening the link first does not affect it.
  async function handleCode(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const supabase = createClient()
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' })

    if (error) {
      setLoading(false)
      setError(
        // Supabase answers a mistyped, expired or spent code the same way.
        error.code === 'otp_expired'
          ? 'That code didn\u2019t work. Check it against the email, or send a new one.'
          : error.message
      )
      return
    }

    // The session cookie is set; refresh so server components render signed in.
    router.replace('/')
    router.refresh()
  }

  if (submitted) {
    return (
      <form onSubmit={handleCode} className="space-y-3">
        <div className="space-y-1 border border-rule bg-chrome px-3 py-2">
          <p className="font-bold">Check your email</p>
          <p className="break-words">
            We sent an email to <strong>{email}</strong>. Open the link in it, or type its code
            below.
          </p>
        </div>

        <div className="space-y-1">
          <label htmlFor="code" className="block">
            Code from the email
          </label>
          <input
            id="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={10}
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="field focus-ring w-full tracking-widest"
          />
        </div>

        {error && <p role="alert" className="text-danger">{error}</p>}

        <button type="submit" disabled={loading} className={BUTTON}>
          {loading ? 'Signing in…' : 'Sign in'}
        </button>

        <button
          type="button"
          onClick={() => {
            setSubmitted(false)
            setCode('')
            setError(null)
          }}
          className="focus-ring inline-flex min-h-10 items-center rounded-[2px] text-link underline"
        >
          Change address or send again
        </button>
      </form>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="space-y-1">
        <label htmlFor="email" className="block">
          Email address
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="field focus-ring w-full placeholder:text-muted"
        />
      </div>

      {error && <p role="alert" className="text-danger">{error}</p>}

      <button type="submit" disabled={loading} className={BUTTON}>
        {loading ? 'Sending…' : 'Send sign-in link'}
      </button>
    </form>
  )
}

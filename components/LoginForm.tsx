'use client'
import { createClient } from '@/lib/supabase/client'
import { useState } from 'react'

export function LoginForm() {
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    setLoading(false)

    if (error) {
      setError(error.message)
      return
    }

    setSubmitted(true)
  }

  if (submitted) {
    return (
      <div className="space-y-1 border border-rule bg-chrome px-3 py-2">
        <p className="font-bold">Check your email</p>
        <p className="break-words">
          We sent a sign-in link to <strong>{email}</strong>. Click it to continue.
        </p>
      </div>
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

      <button type="submit" disabled={loading} className="btn btn-primary focus-ring w-full border-link bg-[color-mix(in_srgb,var(--link)_10%,var(--paper))] text-link hover:bg-[color-mix(in_srgb,var(--link)_18%,var(--paper))]">
        {loading ? 'Sending…' : 'Send sign-in link'}
      </button>
    </form>
  )
}

'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

export function AddFeedForm() {
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState<
    { type: 'success' | 'error' | 'pending'; message: string } | null
  >(null)
  const [submitting, setSubmitting] = useState(false)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const inputId = useId()
  const busy = submitting || isPending

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const trimmed = url.trim()
    if (!trimmed) return

    setSubmitting(true)
    setStatus({ type: 'pending', message: 'Looking for the feed…' })

    try {
      const res = await fetch('/api/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        setStatus({ type: 'error', message: data.error ?? 'Something went wrong.' })
        return
      }

      setStatus({
        type: 'success',
        message: `Added "${data.subscription.title}" — ${data.entryCount} ${
          data.entryCount === 1 ? 'entry' : 'entries'
        } loaded.`,
      })
      setUrl('')
      startTransition(() => router.refresh())
    } catch {
      setStatus({ type: 'error', message: 'Could not reach Readdo. Check your connection and try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-1">
      <label htmlFor={inputId} className="block">
        Feed or website URL
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          type="text"
          inputMode="url"
          autoComplete="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="example.com"
          required
          className="field focus-ring min-w-0 flex-1 placeholder:text-muted"
        />
        <button type="submit" disabled={busy} className="btn btn-primary focus-ring">
          {busy ? 'Adding…' : 'Add source'}
        </button>
      </div>
      {/* Always rendered so screen readers announce changes to it. */}
      <p
        role="status"
        aria-live="polite"
        className={`min-h-5 break-words ${
          status?.type === 'error' ? 'text-danger' : status?.type === 'pending' ? 'text-muted' : 'text-ok'
        }`}
      >
        {status?.message}
      </p>
    </form>
  )
}

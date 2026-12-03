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
  const hintId = useId()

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
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="space-y-1">
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-zinc-900 dark:text-zinc-50"
        >
          Feed or website URL
        </label>
        <p id={hintId} className="text-xs text-zinc-500 dark:text-zinc-400">
          Paste a feed address, or a site like example.com and Readdo will find its feed.
        </p>
      </div>
      <div className="flex gap-2">
        <input
          id={inputId}
          type="text"
          inputMode="url"
          autoComplete="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby={hintId}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="example.com"
          required
          className="flex-1 min-w-0 min-h-10 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
        />
        <button
          type="submit"
          disabled={busy}
          className="min-h-10 rounded-md bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 disabled:opacity-50 transition-colors whitespace-nowrap"
        >
          {busy ? 'Adding…' : 'Add feed'}
        </button>
      </div>

      {/* Always rendered so screen readers announce changes to it. */}
      <p
        role="status"
        aria-live="polite"
        className={`text-sm min-h-5 ${
          status?.type === 'error'
            ? 'text-red-600 dark:text-red-400'
            : status?.type === 'pending'
              ? 'text-zinc-600 dark:text-zinc-400'
              : 'text-green-700 dark:text-green-400'
        }`}
      >
        {status?.message}
      </p>
    </form>
  )
}

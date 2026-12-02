'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

export function AddFeedForm() {
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState<
    { type: 'success'; message: string } | { type: 'error'; message: string } | null
  >(null)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setStatus(null)

    const trimmed = url.trim()
    if (!trimmed) return

    const res = await fetch('/api/subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: trimmed }),
    })

    const data = await res.json()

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
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex gap-2">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/feed.xml"
          required
          className="flex-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100"
        />
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors whitespace-nowrap"
        >
          {isPending ? 'Adding…' : 'Add feed'}
        </button>
      </div>

      {status && (
        <p
          className={`text-sm ${
            status.type === 'error'
              ? 'text-red-600 dark:text-red-400'
              : 'text-green-700 dark:text-green-400'
          }`}
        >
          {status.message}
        </p>
      )}
    </form>
  )
}

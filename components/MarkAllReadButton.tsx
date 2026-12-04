'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

// Must match MARK_ALL_READ_LIMIT in lib/db.ts (not imported: that file is server-only).
const BATCH = 500

type Target = { entryIds: string[] } | { subscriptionId: string }

function plural(n: number) {
  return `${n} ${n === 1 ? 'entry' : 'entries'}`
}

/**
 * Marks the shown entries (queue) or a source's unread entries read, after a
 * confirmation that states the count (REQ-Q-1). The result is announced in a
 * status region; keep this component mounted when count drops to 0 so the
 * message survives the refresh.
 */
export function MarkAllReadButton({ target, count }: { target: Target; count: number }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function markAll() {
    if (count === 0 || busy) return
    if (!window.confirm(`Mark ${plural(count)} as read?`)) return
    setBusy(true)
    setMessage('')
    try {
      const bodies =
        'entryIds' in target
          ? Array.from({ length: Math.ceil(target.entryIds.length / BATCH) }, (_, i) => ({
              entryIds: target.entryIds.slice(i * BATCH, (i + 1) * BATCH),
            }))
          : [target]
      let marked = 0
      for (const body of bodies) {
        const res = await fetch('/api/entries/read-all', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) throw new Error(String(res.status))
        const json = (await res.json()) as { marked?: number }
        marked += json.marked ?? 0
      }
      setMessage(`Marked ${plural(marked)} as read.`)
      startTransition(() => router.refresh())
    } catch {
      setMessage('Could not mark entries read. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const disabled = busy || isPending

  return (
    <div className="inline-flex flex-wrap items-center gap-x-3">
      {count > 0 && (
        <button
          type="button"
          onClick={markAll}
          disabled={disabled}
          className="btn focus-ring"
        >
          {busy ? 'Marking…' : 'Mark all as read'}
        </button>
      )}
      <p role="status" className="text-muted">
        {message}
      </p>
    </div>
  )
}

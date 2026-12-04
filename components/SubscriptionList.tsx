'use client'

import { displaySourceTitle } from '@/lib/source-title'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import type { Database } from '@/lib/supabase/types'
import { SourceFailure } from './FailingSourcesNotice'

type Subscription = Database['public']['Tables']['subscriptions']['Row']

export function SubscriptionList({
  subscriptions,
  unreadCounts,
  noteCounts,
}: {
  subscriptions: Subscription[]
  unreadCounts: Record<string, number>
  /** Notes per subscription, or null when the count could not be checked. */
  noteCounts: Record<string, number> | null
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  async function handleUnsubscribe(sub: Subscription) {
    // Unsubscribing deletes the source's entries, and any notes on them with it.
    // Never do that without telling the reader.
    if (noteCounts === null) {
      const ok = window.confirm(
        `Remove "${sub.title}"? We could not check whether you have notes on its items. Removing a source deletes its items and any notes on them.`
      )
      if (!ok) return
    } else {
      const notes = noteCounts[sub.id] ?? 0
      if (notes > 0) {
        const ok = window.confirm(
          `Remove "${sub.title}"? This also deletes ${notes} ${
            notes === 1 ? 'note' : 'notes'
          } you wrote on its entries. This cannot be undone.`
        )
        if (!ok) return
      }
    }
    await fetch(`/api/subscriptions/${sub.id}`, { method: 'DELETE' })
    startTransition(() => router.refresh())
  }

  return (
    <ul className="divide-y divide-rule border border-rule">
      {subscriptions.map((sub) => {
        const unread = unreadCounts[sub.id] ?? 0
        return (
          <li key={sub.id} className="flex items-start justify-between gap-3 px-2 py-1 hover:bg-chrome">
            <div className="min-w-0 flex-1">
              <Link
                href={`/subscriptions/${sub.id}`}
                className="focus-ring inline-flex min-h-10 items-center gap-1 rounded-[2px] text-link hover:underline"
              >
                <span className="break-words [overflow-wrap:anywhere]">{displaySourceTitle(sub.title, sub.site_url, sub.feed_url)}</span>
                {unread > 0 && <span className="shrink-0 font-bold text-ink">({unread})</span>}
              </Link>
              <p className="break-all text-muted">{sub.feed_url}</p>
              <SourceFailure lastError={sub.last_error} lastErrorAt={sub.last_error_at} />
            </div>
            <button
              type="button"
              onClick={() => handleUnsubscribe(sub)}
              disabled={isPending}
              className="focus-ring inline-flex min-h-10 shrink-0 items-center rounded-[2px] px-1 text-danger hover:underline disabled:opacity-50"
            >
              Remove
            </button>
          </li>
        )
      })}
    </ul>
  )
}

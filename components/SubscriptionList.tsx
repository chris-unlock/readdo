'use client'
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
        `Unsubscribe from "${sub.title}"? We could not check whether you have notes on its entries. Unsubscribing deletes the entries and any notes on them.`
      )
      if (!ok) return
    } else {
      const notes = noteCounts[sub.id] ?? 0
      if (notes > 0) {
        const ok = window.confirm(
          `Unsubscribe from "${sub.title}"? This also deletes ${notes} ${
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
    <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
      {subscriptions.map((sub) => {
        const unread = unreadCounts[sub.id] ?? 0
        return (
          <li
            key={sub.id}
            className="flex items-center justify-between gap-4 px-4 py-2 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
          >
            <div className="min-w-0 flex-1">
              <Link
                href={`/subscriptions/${sub.id}`}
                className="flex items-center min-h-10 rounded-sm font-medium text-sm text-zinc-900 dark:text-zinc-50 hover:underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
              >
                <span className="truncate">{sub.title}</span>
              </Link>
              <p className="text-xs text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                {sub.feed_url}
              </p>
              <div className="mt-0.5">
                <SourceFailure lastError={sub.last_error} lastErrorAt={sub.last_error_at} />
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {unread > 0 && (
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {unread} unread
                </span>
              )}
              <button
                onClick={() => handleUnsubscribe(sub)}
                disabled={isPending}
                className="inline-flex items-center min-h-10 text-xs text-zinc-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50 transition-colors rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
              >
                Unsubscribe
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

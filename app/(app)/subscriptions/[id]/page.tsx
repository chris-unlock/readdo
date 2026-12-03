import { createClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { getEntries } from '@/lib/db'
import { parseSort, SORT_COOKIE } from '@/lib/sort'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { EntryList } from '@/components/EntryList'
import { MarkAllReadButton } from '@/components/MarkAllReadButton'
import { SortToggle } from '@/components/SortToggle'
import { RefreshButton } from '@/components/RefreshButton'
import { SourceFailure } from '@/components/FailingSourcesNotice'
import type { Metadata } from 'next'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const supabase = await createClient()
  // RLS limits this to the caller's own subscriptions.
  const { data: sub } = await supabase
    .from('subscriptions')
    .select('title')
    .eq('id', id)
    .single()
  return { title: sub?.title ? `${sub.title} — Readdo` : 'Readdo' }
}

export default async function SubscriptionPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const { data: sub } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('id', id)
    .single() as { data: import('@/lib/supabase/types').Database['public']['Tables']['subscriptions']['Row'] | null, error: unknown }

  if (!sub) notFound()

  const order = parseSort((await cookies()).get(SORT_COOKIE)?.value)
  const entries = await getEntries(supabase, {
    subscriptionId: id,
    unreadOnly: false,
    order,
  })
  const unreadCount = entries.filter((e) => !e.is_read).length

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/subscriptions"
          className="inline-flex items-center min-h-10 rounded-sm text-sm text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
        >
          ← Subscriptions
        </Link>
        <h1 className="mt-2 text-lg font-semibold text-zinc-900 dark:text-zinc-50 break-words">
          {sub.title}
        </h1>
        {sub.site_url && (
          <a
            href={sub.site_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center min-h-10 max-w-full rounded-sm text-sm text-zinc-400 dark:text-zinc-500 hover:underline break-all focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            {sub.site_url} ↗
          </a>
        )}
        <SourceFailure lastError={sub.last_error} lastErrorAt={sub.last_error_at} />
        <div className="mt-4 flex flex-wrap items-start justify-between gap-2">
          {entries.length > 0 && <SortToggle order={order} />}
          <div className="flex flex-wrap items-start justify-end gap-2">
            <RefreshButton scope={{ subscriptionId: sub.id }} />
            {/* Stays mounted at 0 unread so its status message survives the refresh. */}
            {/* Sends the ids shown, so a refresh in another tab cannot widen what was confirmed. */}
            <MarkAllReadButton
              target={{ entryIds: entries.filter((e) => !e.is_read).map((e) => e.id) }}
              count={unreadCount}
            />
          </div>
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="text-sm text-zinc-400 dark:text-zinc-500">No entries yet.</p>
      ) : (
        <EntryList entries={entries} />
      )}
    </div>
  )
}

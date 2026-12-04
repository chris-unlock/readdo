import { displaySourceTitle } from '@/lib/source-title'
import { createClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { getEntries } from '@/lib/db'
import { parseSort, SORT_COOKIE } from '@/lib/sort'
import { notFound } from 'next/navigation'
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
    .select('title, site_url, feed_url')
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-bold break-words">
            {displaySourceTitle(sub.title, sub.site_url, sub.feed_url)} {unreadCount > 0 && <span className="font-normal text-muted">({unreadCount})</span>}
          </h1>
          {sub.site_url && (
            <a
              href={sub.site_url}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring inline-flex min-h-10 max-w-full items-center rounded-[2px] break-all text-link hover:underline"
            >
              {sub.site_url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
            </a>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {entries.length > 0 && <SortToggle order={order} />}
          <RefreshButton scope={{ subscriptionId: sub.id }} />
          {/* Sends the ids shown, so a refresh in another tab cannot widen what was confirmed. */}
          <MarkAllReadButton
            target={{ entryIds: entries.filter((e) => !e.is_read).map((e) => e.id) }}
            count={unreadCount}
          />
        </div>
      </div>
      <SourceFailure lastError={sub.last_error} lastErrorAt={sub.last_error_at} />
      {entries.length === 0 ? (
        <p className="text-muted">No items.</p>
      ) : (
        <EntryList entries={entries} from={`source:${sub.id}`} showSource={false} />
      )}
    </div>
  )
}
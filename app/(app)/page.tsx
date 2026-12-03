import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getEntries } from '@/lib/db'
import { parseSort, SORT_COOKIE } from '@/lib/sort'
import { EntryList } from '@/components/EntryList'
import { CaughtUp } from '@/components/CaughtUp'
import { EmptyLibrary } from '@/components/EmptyLibrary'
import { MarkAllReadButton } from '@/components/MarkAllReadButton'
import { SortToggle } from '@/components/SortToggle'
import { RefreshButton } from '@/components/RefreshButton'
import { FailingSourcesNotice } from '@/components/FailingSourcesNotice'
import { getFailingSubscriptions } from '@/lib/feed/refresh'
import Link from 'next/link'

export const metadata = { title: 'Readdo' }

export default async function QueuePage() {
  const supabase = await createClient()
  const order = parseSort((await cookies()).get(SORT_COOKIE)?.value)
  const [entries, failing] = await Promise.all([
    getEntries(supabase, { unreadOnly: true, order }),
    // The notice is advisory: never let it break the queue.
    getFailingSubscriptions(supabase).catch(() => []),
  ])

  if (entries.length === 0) {
    // Check if user has any subscriptions at all
    const { data: subs } = await supabase.from('subscriptions').select('id').limit(1)
    const hasSubs = (subs?.length ?? 0) > 0
    if (!hasSubs) return <EmptyLibrary />
    return <CaughtUp failingSources={failing} />
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            Unread{' '}
            <span className="text-zinc-400 dark:text-zinc-500 font-normal text-base">
              ({entries.length})
            </span>
          </h1>
          <Link
            href="/subscriptions"
            className="inline-flex items-center min-h-10 rounded-sm text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            Manage subscriptions →
          </Link>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <SortToggle order={order} />
          <div className="flex flex-wrap items-start justify-end gap-2">
            <RefreshButton scope="all" />
            <MarkAllReadButton
              target={{ entryIds: entries.map((e) => e.id) }}
              count={entries.length}
            />
          </div>
        </div>
        <FailingSourcesNotice failing={failing} />
      </div>
      <EntryList entries={entries} />
    </div>
  )
}

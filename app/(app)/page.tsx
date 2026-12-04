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
    const { data: subs } = await supabase.from('subscriptions').select('id').limit(1)
    if ((subs?.length ?? 0) === 0) return <EmptyLibrary />
    return <CaughtUp failingSources={failing} />
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold">
          All unread <span className="font-normal text-muted">({entries.length})</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <SortToggle order={order} />
          <RefreshButton scope="all" />
          <MarkAllReadButton target={{ entryIds: entries.map((e) => e.id) }} count={entries.length} />
        </div>
      </div>
      <FailingSourcesNotice failing={failing} />
      <EntryList entries={entries} from="queue" />
    </div>
  )
}

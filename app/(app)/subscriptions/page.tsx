import { createClient } from '@/lib/supabase/server'
import { getSubscriptions, getEntries, getNoteCountsBySubscription } from '@/lib/db'
import { AddFeedForm } from '@/components/AddFeedForm'
import { SubscriptionList } from '@/components/SubscriptionList'
import { RefreshButton } from '@/components/RefreshButton'
import { OpmlPanel } from '@/components/OpmlPanel'
import { ExportPanel } from '@/components/ExportPanel'

export const metadata = { title: 'Sources — Readdo' }

export default async function SubscriptionsPage() {
  const supabase = await createClient()
  const [subscriptions, allEntries, noteCounts] = await Promise.all([
    getSubscriptions(supabase),
    getEntries(supabase, { unreadOnly: true }),
    // null means "could not check": the unsubscribe prompt then warns generically
    // instead of silently skipping the warning.
    getNoteCountsBySubscription(supabase).catch(() => null),
  ])

  // Build unread count per subscription
  const unreadCounts = allEntries.reduce<Record<string, number>>((acc, e) => {
    if (!e.is_read) acc[e.subscription_id] = (acc[e.subscription_id] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold">
          Sources {subscriptions.length > 0 && <span className="font-normal text-muted">({subscriptions.length})</span>}
        </h1>
        {subscriptions.length > 0 && <RefreshButton scope="all" />}
      </div>

      <section aria-labelledby="add-heading" className="space-y-2">
        <h2 id="add-heading" className="font-bold">
          Add a source
        </h2>
        <AddFeedForm />
      </section>

      {subscriptions.length > 0 && (
        <SubscriptionList subscriptions={subscriptions} unreadCounts={unreadCounts} noteCounts={noteCounts} />
      )}

      {/* Used rarely, so closed by default and last on the page. */}
      <details className="border-t border-rule pt-2">
        <summary className="focus-ring inline-flex min-h-10 cursor-pointer items-center rounded-[2px] font-bold">
          Import and export
        </summary>
        <div className="space-y-4 pt-2">
          <OpmlPanel />
          <ExportPanel />
        </div>
      </details>
    </div>
  )
}
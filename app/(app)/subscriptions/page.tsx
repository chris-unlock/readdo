import { createClient } from '@/lib/supabase/server'
import { getSubscriptions, getEntries, getNoteCountsBySubscription } from '@/lib/db'
import { AddFeedForm } from '@/components/AddFeedForm'
import { SubscriptionList } from '@/components/SubscriptionList'
import { RefreshButton } from '@/components/RefreshButton'
import { OpmlPanel } from '@/components/OpmlPanel'
import { ExportPanel } from '@/components/ExportPanel'

export const metadata = { title: 'Subscriptions — Readdo' }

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
    <div className="space-y-8">
      <div>
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 mb-4">
          Add a feed
        </h1>
        <AddFeedForm />
      </div>

      {subscriptions.length > 0 && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 className="text-base font-medium text-zinc-900 dark:text-zinc-50">
              Your subscriptions
            </h2>
            <RefreshButton scope="all" />
          </div>
          <SubscriptionList
            subscriptions={subscriptions}
            unreadCounts={unreadCounts}
            noteCounts={noteCounts}
          />
        </div>
      )}

      <OpmlPanel />
      <ExportPanel />
    </div>
  )
}

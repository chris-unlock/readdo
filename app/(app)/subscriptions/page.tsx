import { SignOutButton } from '@/components/SignOutButton'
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
    <div className="space-y-6">
      <h1 className="text-lg font-bold">Subscriptions</h1>

      <section aria-labelledby="add-heading" className="space-y-2">
        <h2 id="add-heading" className="font-bold">
          Add a subscription
        </h2>
        <AddFeedForm />
      </section>

      {subscriptions.length > 0 && (
        <section aria-labelledby="sources-heading" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="sources-heading" className="font-bold">
              Sources <span className="font-normal text-muted">({subscriptions.length})</span>
            </h2>
            <RefreshButton scope="all" />
          </div>
          <SubscriptionList
            subscriptions={subscriptions}
            unreadCounts={unreadCounts}
            noteCounts={noteCounts}
          />
        </section>
      )}

      <section aria-labelledby="io-heading" className="space-y-3 border-t border-rule pt-4">
        <h2 id="io-heading" className="font-bold">
          Import and export
        </h2>
        <OpmlPanel />
        <ExportPanel />
      </section>
      {/* On phones the top bar has no room for it. */}
      <p className="border-t border-rule pt-4 text-muted sm:hidden">
        <SignOutButton />
      </p>
    </div>
  )
}

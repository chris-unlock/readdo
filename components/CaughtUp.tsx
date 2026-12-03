import Link from 'next/link'
import { RefreshButton } from './RefreshButton'
import { FailingSourcesNotice } from './FailingSourcesNotice'

export function CaughtUp({
  failingSources = [],
}: {
  /** Sources whose last refresh failed; shown as one quiet line under the links. */
  failingSources?: { id: string; title: string }[]
}) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
        You&rsquo;re all caught up.
      </h1>
      <p className="text-sm text-zinc-400 dark:text-zinc-500">
        Nothing new until you check again.
      </p>
      <div className="pt-1">
        <RefreshButton scope="all" label="Check for new posts" />
      </div>
      <div className="mt-2 flex flex-col items-center">
        <Link
          href="/read"
          className="inline-flex items-center min-h-10 rounded-sm text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
        >
          Read entries →
        </Link>
        <Link
          href="/subscriptions"
          className="inline-flex items-center min-h-10 rounded-sm text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
        >
          Browse subscriptions →
        </Link>
      </div>
      <FailingSourcesNotice failing={failingSources} />
    </div>
  )
}

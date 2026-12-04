import { RefreshButton } from './RefreshButton'
import { FailingSourcesNotice } from './FailingSourcesNotice'

export function CaughtUp({
  failingSources = [],
}: {
  failingSources?: { id: string; title: string }[]
}) {
  return (
    <div className="flex flex-col items-center gap-4 py-24 text-center">
      <div className="space-y-2">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="mx-auto h-7 w-7 text-link"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="4 12.5 9.5 18 20 6" />
        </svg>
        <h1 className="text-xl font-bold">You&rsquo;re all caught up.</h1>
        <p className="text-[15px] text-muted">
          Go <strong className="text-link">do</strong> something.
        </p>
      </div>
      <RefreshButton scope="all" label="Check for new posts" />
      <FailingSourcesNotice failing={failingSources} />
    </div>
  )
}

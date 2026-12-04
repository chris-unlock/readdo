import { RefreshButton } from './RefreshButton'
import { FailingSourcesNotice } from './FailingSourcesNotice'

export function CaughtUp({
  failingSources = [],
}: {
  failingSources?: { id: string; title: string }[]
}) {
  return (
    <div className="flex flex-col items-center gap-4 py-24 text-center">
      <h1 className="text-xl font-bold">You&rsquo;re all caught up.</h1>
      <RefreshButton scope="all" label="Check for new posts" />
      <FailingSourcesNotice failing={failingSources} />
    </div>
  )
}

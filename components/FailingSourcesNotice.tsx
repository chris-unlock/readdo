import Link from 'next/link'
import { LocalTime } from './LocalTime'

/**
 * Queue notice: one quiet line when any source's last refresh failed.
 * Renders nothing when every source is healthy.
 */
export function FailingSourcesNotice({
  failing,
}: {
  failing: { id: string; title: string }[]
}) {
  if (failing.length === 0) return null
  const text =
    failing.length === 1
      ? `“${failing[0].title}” could not be refreshed.`
      : `${failing.length} sources could not be refreshed.`
  return (
    <p className="text-muted">
      {text}{' '}
      <Link
        href="/subscriptions"
        className="focus-ring inline-flex min-h-10 items-center rounded-[2px] text-link hover:underline"
      >
        See subscriptions
      </Link>
    </p>
  )
}

/** Marker for one failing source (subscriptions list and source page). */
export function SourceFailure({
  lastError,
  lastErrorAt,
}: {
  lastError: string | null
  lastErrorAt: string | null
}) {
  if (!lastError) return null
  return (
    <p className="break-words text-danger [overflow-wrap:anywhere]">
      Last refresh failed
      {lastErrorAt && (
        <>
          {' '}
          <LocalTime iso={lastErrorAt} />
        </>
      )}
      : {lastError}
    </p>
  )
}

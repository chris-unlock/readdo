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
    <p className="text-sm text-zinc-500 dark:text-zinc-400">
      {text}{' '}
      <Link
        href="/subscriptions"
        className="underline underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 rounded-sm"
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
    <p className="text-xs text-amber-700 dark:text-amber-400">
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

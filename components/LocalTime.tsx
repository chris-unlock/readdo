'use client'

import { useSyncExternalStore } from 'react'

const noop = () => () => {}

/**
 * A timestamp in the reader's own time zone. The server does not know it, so
 * the server render shows nothing and the browser fills the time in.
 */
export function LocalTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noop,
    () =>
      new Date(iso).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }),
    () => ''
  )
  return <time dateTime={iso}>{text}</time>
}

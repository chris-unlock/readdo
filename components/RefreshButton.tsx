'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

type Scope = 'all' | { subscriptionId: string }

type RefreshResponse = {
  newEntries?: number
  refreshed?: number
  failed?: number
  skipped?: number
  deferred?: number
  error?: string
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`
}

function describe(scope: Scope, data: RefreshResponse): string {
  const newEntries = data.newEntries ?? 0
  const failed = data.failed ?? 0

  if (scope !== 'all') {
    if (failed > 0) return `Refresh failed: ${data.error ?? 'could not load this feed.'}`
    return newEntries > 0 ? `${plural(newEntries, 'new entry', 'new entries')}.` : 'No new entries.'
  }

  const refreshed = data.refreshed ?? 0
  const skipped = data.skipped ?? 0
  const deferred = data.deferred ?? 0
  if (refreshed === 0 && failed === 0 && deferred === 0 && skipped > 0) {
    return 'Sources were refreshed in the last 2 minutes. Try again shortly.'
  }
  const parts = [newEntries > 0 ? `${plural(newEntries, 'new entry', 'new entries')}.` : 'No new entries.']
  if (failed > 0) parts.push(`${plural(failed, 'source', 'sources')} failed.`)
  if (deferred > 0) parts.push(`${plural(deferred, 'source was', 'sources were')} not reached. Refresh again to finish.`)
  return parts.join(' ')
}

export function RefreshButton({
  scope = 'all',
  label,
}: {
  scope?: Scope
  /** Button text. Defaults to "Refresh" for one source and "Refresh all" for all. */
  label?: string
}) {
  const router = useRouter()
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState('')
  const busy = isRefreshing || isPending

  async function refresh() {
    setIsRefreshing(true)
    setMessage('Refreshing…')
    const url = scope === 'all' ? '/api/refresh' : `/api/subscriptions/${scope.subscriptionId}/refresh`
    try {
      const res = await fetch(url, { method: 'POST' })
      if (res.status === 401) {
        setMessage('Your session has ended. Sign in again to refresh.')
        return
      }
      const data = (await res.json().catch(() => null)) as RefreshResponse | null
      if (!res.ok || !data) {
        setMessage(data?.error ?? 'Refresh failed. Try again.')
        return
      }
      setMessage(describe(scope, data))
      startTransition(() => router.refresh())
    } catch {
      setMessage('Refresh failed. Check your connection and try again.')
    } finally {
      setIsRefreshing(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <button
        type="button"
        onClick={refresh}
        disabled={busy}
        className="min-h-10 rounded-md border border-zinc-300 dark:border-zinc-600 px-3 py-1.5 text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
      >
        {isRefreshing ? 'Refreshing…' : label ?? (scope === 'all' ? 'Refresh all' : 'Refresh')}
      </button>
      {/* Always rendered so screen readers announce changes to its text. */}
      <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
        {message}
      </p>
    </div>
  )
}

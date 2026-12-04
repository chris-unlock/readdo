'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { isShortcutEvent } from '@/lib/keys'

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
  const button = useRef<HTMLButtonElement>(null)

  // r refreshes (REQ-KB-1). Only the first refresh button on the page answers.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'r' || !isShortcutEvent(e)) return
      if (document.querySelector('[data-refresh-button]') !== button.current) return
      e.preventDefault()
      button.current?.click()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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
    <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <button
        ref={button}
        data-refresh-button
        title="Refresh (r)"
        aria-keyshortcuts="r"
        type="button"
        onClick={refresh}
        disabled={busy}
        className="btn focus-ring"
      >
        {isRefreshing ? 'Refreshing…' : label ?? (scope === 'all' ? 'Refresh all' : 'Refresh')}
      </button>
      {/* Always rendered so screen readers announce changes to its text. */}
      <p role="status" className="text-muted">
        {message}
      </p>
    </div>
  )
}

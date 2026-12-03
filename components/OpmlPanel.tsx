'use client'

import { useId, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { OpmlImportSummary, OpmlResult, OpmlResultStatus } from '@/lib/opml'

const STATUS_LABEL: Record<OpmlResultStatus, string> = {
  added: 'Added',
  already_subscribed: 'Already subscribed',
  failed: 'Failed',
  skipped: 'Skipped',
  not_attempted: 'Not attempted',
}

const STATUS_CLASS: Record<OpmlResultStatus, string> = {
  added: 'text-green-700 dark:text-green-400',
  already_subscribed: 'text-zinc-600 dark:text-zinc-400',
  failed: 'text-red-600 dark:text-red-400',
  skipped: 'text-amber-700 dark:text-amber-400',
  not_attempted: 'text-amber-700 dark:text-amber-400',
}

function summaryText(s: OpmlImportSummary): string {
  const parts = [
    s.added && `${s.added} added`,
    s.already_subscribed && `${s.already_subscribed} already subscribed`,
    s.failed && `${s.failed} failed`,
    s.skipped && `${s.skipped} skipped`,
    s.not_attempted && `${s.not_attempted} not attempted`,
  ].filter(Boolean)
  return parts.length ? `Import finished: ${parts.join(', ')}.` : 'Import finished: no feeds found in this file.'
}

export function OpmlPanel() {
  const inputId = useId()
  const hintId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const [hasFile, setHasFile] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<{ results: OpmlResult[]; summary: OpmlImportSummary } | null>(null)
  const [, startTransition] = useTransition()
  const router = useRouter()

  async function handleImport(e: React.FormEvent) {
    e.preventDefault()
    const file = fileRef.current?.files?.[0]
    if (!file || running) return
    setError(null)
    setOutcome(null)
    setRunning(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/opml', { method: 'POST', body: form })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        setError(data?.error ?? 'Import failed. Try again.')
        return
      }
      setOutcome(data)
      if (data.summary?.added) startTransition(() => router.refresh())
    } catch {
      setError('Import failed. Check your connection and try again.')
    } finally {
      setRunning(false)
    }
  }

  return (
    <section aria-labelledby={`${inputId}-heading`} className="space-y-3">
      <h2 id={`${inputId}-heading`} className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
        Import and export
      </h2>
      <form onSubmit={handleImport} className="space-y-2">
        <label htmlFor={inputId} className="block text-sm text-zinc-700 dark:text-zinc-300">
          OPML file
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            id={inputId}
            ref={fileRef}
            type="file"
            name="file"
            accept=".opml,.xml,text/x-opml,text/xml,application/xml"
            aria-describedby={hintId}
            onChange={(e) => setHasFile(Boolean(e.target.files?.length))}
            className="min-w-0 max-w-full flex-1 min-h-10 text-sm text-zinc-700 dark:text-zinc-300 file:mr-3 file:rounded-md file:border file:border-zinc-300 dark:file:border-zinc-700 file:bg-white dark:file:bg-zinc-800 file:min-h-10 file:px-3 file:py-1.5 file:text-sm file:text-zinc-900 dark:file:text-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 rounded-md"
          />
          <button
            type="submit"
            disabled={running || !hasFile}
            className="min-h-10 rounded-md bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            {running ? 'Importing…' : 'Import'}
          </button>
        </div>
        <p id={hintId} className="text-xs text-zinc-500 dark:text-zinc-400">
          Up to 1 MB and 50 new feeds per import. Feeds you already follow are left as they are.
        </p>
      </form>

      <div role="status" aria-live="polite" className="space-y-2">
        {running && <p className="text-sm text-zinc-600 dark:text-zinc-400">Importing feeds. This can take up to a minute.</p>}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {outcome && (
          <>
            <p className="text-sm text-zinc-900 dark:text-zinc-50">{summaryText(outcome.summary)}</p>
            {outcome.results.length > 0 && (
              <ul className="space-y-1 text-sm">
                {outcome.results.map((r, i) => (
                  <li key={`${i}-${r.url}`} className="break-words [overflow-wrap:anywhere]">
                    <span className={`font-medium ${STATUS_CLASS[r.status]}`}>{STATUS_LABEL[r.status]}:</span>{' '}
                    <span className="text-zinc-900 dark:text-zinc-50">{r.title}</span>
                    {r.url && r.url !== r.title && (
                      <span className="text-zinc-500 dark:text-zinc-400"> ({r.url})</span>
                    )}
                    {r.status === 'added' && typeof r.entryCount === 'number' && (
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {' '}
                        {r.entryCount} {r.entryCount === 1 ? 'entry' : 'entries'}
                      </span>
                    )}
                    {r.message && <span className="text-zinc-600 dark:text-zinc-400"> {r.message}</span>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      <p>
        <a
          href="/api/opml"
          download="readdo-subscriptions.opml"
          className="inline-flex items-center min-h-10 text-sm text-zinc-900 dark:text-zinc-50 underline underline-offset-2 hover:text-zinc-600 dark:hover:text-zinc-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 rounded-sm"
        >
          Export subscriptions (OPML)
        </a>
      </p>
    </section>
  )
}

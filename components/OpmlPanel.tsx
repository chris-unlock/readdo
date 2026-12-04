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
  added: 'text-ok',
  already_subscribed: 'text-muted',
  failed: 'text-danger',
  skipped: 'text-muted',
  not_attempted: 'text-muted',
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
    <div className="space-y-2">
      <form onSubmit={handleImport} className="space-y-1">
        <label htmlFor={inputId} className="block">
          OPML file
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            id={inputId}
            ref={fileRef}
            type="file"
            name="file"
            accept=".opml,.xml,text/x-opml,text/xml,application/xml"
            onChange={(e) => setHasFile(Boolean(e.target.files?.length))}
            className="focus-ring min-h-10 min-w-0 max-w-full flex-1 rounded-[2px] text-muted file:mr-2 file:min-h-10 file:rounded-[2px] file:border file:border-solid file:border-rule file:bg-paper file:px-3 file:text-[13px] file:text-ink hover:file:bg-chrome"
          />
          <button type="submit" disabled={running || !hasFile} className="btn btn-primary focus-ring">
            {running ? 'Importing…' : 'Import'}
          </button>
          <a
            href="/api/opml"
            download="readdo-subscriptions.opml"
            className="focus-ring inline-flex min-h-10 items-center rounded-[2px] text-link hover:underline"
          >
            Export subscriptions (OPML)
          </a>
        </div>
      </form>

      <div role="status" aria-live="polite" className="space-y-1">
        {running && <p className="text-muted">Importing feeds. This can take up to a minute.</p>}
        {error && <p className="text-danger">{error}</p>}
        {outcome && (
          <>
            <p>{summaryText(outcome.summary)}</p>
            {outcome.results.length > 0 && (
              <ul className="divide-y divide-rule border border-rule">
                {outcome.results.map((r, i) => (
                  <li key={`${i}-${r.url}`} className="break-words px-2 py-1 [overflow-wrap:anywhere]">
                    <span className={`font-bold ${STATUS_CLASS[r.status]}`}>{STATUS_LABEL[r.status]}:</span>{' '}
                    <span>{r.title}</span>
                    {r.url && r.url !== r.title && <span className="text-muted"> ({r.url})</span>}
                    {r.status === 'added' && typeof r.entryCount === 'number' && (
                      <span className="text-muted">
                        {' '}
                        {r.entryCount} {r.entryCount === 1 ? 'entry' : 'entries'}
                      </span>
                    )}
                    {r.message && <span className="text-muted"> {r.message}</span>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  )
}
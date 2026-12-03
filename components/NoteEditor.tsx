'use client'
import { useEffect, useId, useMemo, useState } from 'react'
import { NOTE_MAX_LENGTH, noteLength } from '@/lib/notes'

type Renderer = (source: string) => string

type Status =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'ok'; message: string }
  | { kind: 'error'; message: string }

const buttonBase =
  'rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed'

export function NoteEditor({
  entryId,
  initialBody,
}: {
  entryId: string
  initialBody: string | null
}) {
  const initial = initialBody ?? ''
  const [body, setBody] = useState(initial)
  const [savedBody, setSavedBody] = useState(initial) // what the server has
  const [tab, setTab] = useState<'write' | 'preview'>(initial ? 'preview' : 'write')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const uid = useId()

  const dirty = body !== savedBody
  const length = noteLength(body)
  const overBy = length - NOTE_MAX_LENGTH
  const tooLong = overBy > 0
  const hasSavedNote = savedBody !== ''
  const working = status.kind === 'working'

  // The Markdown renderer is loaded the first time the Preview tab opens, never
  // on the server. If it ever fails to load, only the preview is affected:
  // reading the entry and writing the note keep working.
  const [render, setRender] = useState<Renderer | null>(null)
  const [previewFailed, setPreviewFailed] = useState(false)

  useEffect(() => {
    if (tab !== 'preview' || render) return
    let cancelled = false
    import('@/lib/markdown')
      .then((m) => {
        if (!cancelled) setRender(() => m.renderMarkdown)
      })
      .catch(() => {
        if (!cancelled) setPreviewFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [tab, render])

  const previewHtml = useMemo(() => (render ? render(body) : ''), [render, body])

  // Warn before leaving the page with text that has not been saved.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function save() {
    if (!dirty || tooLong || working) return
    setStatus({ kind: 'working' })
    try {
      const res = await fetch(`/api/entries/${entryId}/note`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        // Keep the text exactly as typed so nothing is lost.
        setStatus({
          kind: 'error',
          message: data?.error ?? 'Could not save your note. Your text is still here.',
        })
        return
      }
      if (data?.note) {
        setSavedBody(data.note.body)
        setStatus({ kind: 'ok', message: 'Saved.' })
      } else {
        // Saving only whitespace removes the note.
        setSavedBody('')
        setBody('')
        setTab('write')
        setStatus({ kind: 'ok', message: 'Note removed.' })
      }
    } catch {
      setStatus({
        kind: 'error',
        message: 'Could not reach the server. Your text is still here. Try again.',
      })
    }
  }

  async function remove() {
    if (!hasSavedNote) {
      // Nothing on the server yet: just clear the editor.
      setBody('')
      setStatus({ kind: 'idle' })
      return
    }
    if (!window.confirm('Delete this note? This cannot be undone.')) return

    setStatus({ kind: 'working' })
    try {
      const res = await fetch(`/api/entries/${entryId}/note`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setStatus({
          kind: 'error',
          message: data?.error ?? 'Could not delete your note. It is still saved.',
        })
        return
      }
      setBody('')
      setSavedBody('')
      setTab('write')
      setStatus({ kind: 'ok', message: 'Note deleted.' })
    } catch {
      setStatus({
        kind: 'error',
        message: 'Could not reach the server. Your note is unchanged. Try again.',
      })
    }
  }

  const tabClass = (active: boolean) =>
    `px-3 py-1.5 text-sm transition-colors ${
      active
        ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-900'
        : 'bg-white text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
    }`

  return (
    <section
      aria-labelledby={`${uid}-heading`}
      className="mt-10 space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2
          id={`${uid}-heading`}
          className="text-base font-semibold text-zinc-900 dark:text-zinc-50"
        >
          Your note
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Private. Only you can see it. Markdown is supported.
        </p>
      </div>

      <div
        role="group"
        aria-label="Note view"
        className="inline-flex overflow-hidden rounded-md border border-zinc-300 dark:border-zinc-700"
      >
        <button
          type="button"
          aria-pressed={tab === 'write'}
          onClick={() => setTab('write')}
          className={tabClass(tab === 'write')}
        >
          Write
        </button>
        <button
          type="button"
          aria-pressed={tab === 'preview'}
          onClick={() => setTab('preview')}
          className={`border-l border-zinc-300 dark:border-zinc-700 ${tabClass(tab === 'preview')}`}
        >
          Preview
        </button>
      </div>

      {tab === 'write' ? (
        <div className="space-y-1.5">
          <label
            htmlFor={`${uid}-text`}
            className="text-sm font-medium text-zinc-700 dark:text-zinc-300"
          >
            Note (Markdown)
          </label>
          <textarea
            id={`${uid}-text`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault()
                void save()
              }
            }}
            rows={8}
            spellCheck
            aria-describedby={`${uid}-hint`}
            className="block min-h-48 w-full resize-y rounded-md border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 dark:focus:ring-zinc-100"
            placeholder="Write what you want to remember about this entry."
          />
          <p id={`${uid}-hint`} className="text-xs text-zinc-500 dark:text-zinc-400">
            Press Ctrl+Enter (Cmd+Enter on Mac) to save.
          </p>
        </div>
      ) : (
        <div
          aria-label="Note preview"
          className="min-h-24 rounded-md border border-zinc-200 px-4 py-3 dark:border-zinc-800"
        >
          {previewFailed ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              The preview is not available right now. Your note is safe. Switch to Write to edit it.
            </p>
          ) : !body.trim() ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Nothing to preview yet.</p>
          ) : !render ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading preview…</p>
          ) : (
            <div
              className="prose prose-zinc max-w-none dark:prose-invert prose-a:text-zinc-700 dark:prose-a:text-zinc-300"
              // Safe by construction: lib/markdown.ts escapes HTML, disables images
              // and allows only http, https and mailto links.
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void save()}
          disabled={!dirty || tooLong || working}
          className={`${buttonBase} bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200`}
        >
          {working ? 'Working…' : 'Save note'}
        </button>
        {(hasSavedNote || body !== '') && (
          <button
            type="button"
            onClick={() => void remove()}
            disabled={working}
            className={`${buttonBase} text-zinc-600 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400`}
          >
            {hasSavedNote ? 'Delete note' : 'Clear'}
          </button>
        )}
        <span
          className={`ml-auto text-xs ${
            tooLong ? 'text-red-600 dark:text-red-400' : 'text-zinc-400 dark:text-zinc-500'
          }`}
        >
          {length.toLocaleString()} / {NOTE_MAX_LENGTH.toLocaleString()}
        </span>
      </div>

      <div role="status" aria-live="polite" className="min-h-5 text-sm">
        {status.kind === 'ok' && (
          <span className="text-green-700 dark:text-green-400">{status.message}</span>
        )}
        {status.kind === 'working' && (
          <span className="text-zinc-500 dark:text-zinc-400">Working…</span>
        )}
        {status.kind !== 'ok' && status.kind !== 'working' && dirty && !tooLong && (
          <span className="text-zinc-500 dark:text-zinc-400">Unsaved changes</span>
        )}
      </div>
      {tooLong && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          This note is {overBy.toLocaleString()} characters over the{' '}
          {NOTE_MAX_LENGTH.toLocaleString()} limit. Shorten it to save.
        </p>
      )}
      {status.kind === 'error' && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {status.message}
        </p>
      )}
    </section>
  )
}

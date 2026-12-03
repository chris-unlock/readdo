'use client'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { NOTE_MAX_LENGTH, noteLength } from '@/lib/notes'

type Renderer = (source: string) => string

type Status =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'ok'; message: string }
  | { kind: 'error'; message: string }

const buttonBase =
  'min-h-10 rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100'
const primaryButton = `${buttonBase} bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200`
const quietButton = `${buttonBase} text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50`
const dangerButton = `${buttonBase} text-zinc-600 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400`

/**
 * One private note per entry.
 *   No note yet:  the editor is open, with "Save note".
 *   Note saved:   the note is shown formatted, with "Edit" and "Delete".
 *   Editing:      the editor, with "Save" and "Cancel".
 */
export function NoteEditor({
  entryId,
  initialBody,
}: {
  entryId: string
  initialBody: string | null
}) {
  const initial = initialBody ?? ''
  const [body, setBody] = useState(initial) // text in the editor
  const [savedBody, setSavedBody] = useState(initial) // what the server has
  const [editing, setEditing] = useState(initial === '')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const uid = useId()

  const hasSavedNote = savedBody !== ''
  const dirty = body !== savedBody
  const length = noteLength(body)
  const overBy = length - NOTE_MAX_LENGTH
  const tooLong = overBy > 0
  const working = status.kind === 'working'

  // The Markdown renderer loads in the browser only when a saved note is shown.
  // Until it loads, or if it fails, the note is shown as plain text, so it is
  // always readable.
  const [render, setRender] = useState<Renderer | null>(null)
  useEffect(() => {
    if (editing || !hasSavedNote || render) return
    let cancelled = false
    import('@/lib/markdown')
      .then((m) => {
        if (!cancelled) setRender(() => m.renderMarkdown)
      })
      .catch(() => {
        // Keep the plain-text fallback.
      })
    return () => {
      cancelled = true
    }
  }, [editing, hasSavedNote, render])

  const noteHtml = useMemo(() => (render ? render(savedBody) : ''), [render, savedBody])

  // Warn before leaving the page with text that has not been saved.
  useEffect(() => {
    if (!editing || !dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [editing, dirty])

  function startEditing() {
    setBody(savedBody)
    setStatus({ kind: 'idle' })
    setEditing(true)
    requestAnimationFrame(() => textareaRef.current?.focus())
  }

  function cancelEditing() {
    if (dirty && !window.confirm('Discard your changes to this note?')) return
    setBody(savedBody)
    setStatus({ kind: 'idle' })
    setEditing(false)
  }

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
        setBody(data.note.body)
        setEditing(false)
        setStatus({ kind: 'ok', message: 'Saved.' })
      } else {
        // Saving only whitespace removes the note.
        setSavedBody('')
        setBody('')
        setEditing(true)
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
      setEditing(true)
      setStatus({ kind: 'ok', message: 'Note deleted.' })
    } catch {
      setStatus({
        kind: 'error',
        message: 'Could not reach the server. Your note is unchanged. Try again.',
      })
    }
  }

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
          Private. Only you can see it.
        </p>
      </div>

      {editing ? (
        <>
          <div className="space-y-1.5">
            <label htmlFor={`${uid}-text`} className="sr-only">
              Note text
            </label>
            <textarea
              id={`${uid}-text`}
              ref={textareaRef}
              value={body}
              onChange={(e) => {
                setBody(e.target.value)
                if (status.kind === 'ok') setStatus({ kind: 'idle' })
              }}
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
              Markdown works: **bold**, *italic*, # headings, - lists, [links](https://…).
              Ctrl+Enter (Cmd+Enter on Mac) saves.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void save()}
              disabled={!dirty || tooLong || working}
              className={primaryButton}
            >
              {working ? 'Saving…' : hasSavedNote ? 'Save' : 'Save note'}
            </button>
            {hasSavedNote ? (
              <button
                type="button"
                onClick={cancelEditing}
                disabled={working}
                className={quietButton}
              >
                Cancel
              </button>
            ) : (
              body !== '' && (
                <button
                  type="button"
                  onClick={() => setBody('')}
                  disabled={working}
                  className={quietButton}
                >
                  Clear
                </button>
              )
            )}
            <span
              className={`ml-auto text-xs ${
                tooLong ? 'text-red-600 dark:text-red-400' : 'text-zinc-400 dark:text-zinc-500'
              }`}
            >
              {length.toLocaleString()} / {NOTE_MAX_LENGTH.toLocaleString()}
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="rounded-md border border-zinc-200 px-4 py-3 dark:border-zinc-800">
            {render ? (
              <div
                className="prose prose-zinc max-w-none dark:prose-invert prose-a:text-zinc-700 dark:prose-a:text-zinc-300"
                // Safe by construction: lib/markdown.ts escapes HTML, disables images
                // and allows only http, https and mailto links.
                dangerouslySetInnerHTML={{ __html: noteHtml }}
              />
            ) : (
              <p className="whitespace-pre-wrap text-zinc-800 dark:text-zinc-200">{savedBody}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={startEditing} disabled={working} className={primaryButton}>
              Edit
            </button>
            <button type="button" onClick={() => void remove()} disabled={working} className={dangerButton}>
              Delete
            </button>
          </div>
        </>
      )}

      <div role="status" aria-live="polite" className="min-h-5 text-sm">
        {status.kind === 'ok' && (
          <span className="text-green-700 dark:text-green-400">{status.message}</span>
        )}
        {status.kind === 'working' && (
          <span className="text-zinc-500 dark:text-zinc-400">Working…</span>
        )}
        {editing && status.kind === 'idle' && dirty && !tooLong && (
          <span className="text-zinc-500 dark:text-zinc-400">Unsaved changes</span>
        )}
      </div>
      {editing && tooLong && (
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

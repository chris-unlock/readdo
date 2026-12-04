'use client'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { NOTE_MAX_LENGTH, noteLength } from '@/lib/notes'

type Renderer = (source: string) => string

const FORMATTING: [string, ReactNode][] = [
  ['## Heading', <strong key="h">Heading</strong>],
  ['**bold**', <strong key="b">bold</strong>],
  ['*italic*', <em key="i">italic</em>],
  ['- item', 'List item'],
  ['> quote', 'Quote'],
  ['`code`', <code key="c">code</code>],
  ['[text](https://…)', 'Link'],
  ['Blank line', 'New paragraph'],
  ['Ctrl+Enter', 'Save'],
]

/** Collapsed by default; the summary tells the reader the field takes Markdown. */
function FormattingGuide({ id }: { id: string }) {
  return (
    <details className="text-muted">
      <summary id={id} className="focus-ring inline-flex min-h-10 cursor-pointer items-center rounded-[2px] hover:text-ink hover:underline">
        Markdown formatting
      </summary>
      <table className="mt-1 w-full max-w-md text-ink">
        <tbody>
          {FORMATTING.map(([type, result]) => (
            <tr key={type} className="border-t border-rule">
              <th scope="row" className="py-1.5 pr-4 text-left font-mono font-normal break-all">
                {type}
              </th>
              <td className="py-1.5">{result}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

type Status =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'ok'; message: string }
  | { kind: 'error'; message: string }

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
    <section aria-labelledby={`${uid}-heading`} data-unsaved-note={editing && dirty ? "true" : undefined} className="mt-8 space-y-2 border-t border-rule pt-4">
      <h2 id={`${uid}-heading`} className="text-lg font-bold">
        Note
      </h2>

      {editing ? (
        <>
          <div className="space-y-1">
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
              aria-describedby={`${uid}-guide`}
              className="field focus-ring block min-h-48 w-full resize-y py-2"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void save()}
              disabled={!dirty || tooLong || working}
              className="btn btn-primary focus-ring"
            >
              {working ? 'Saving…' : hasSavedNote ? 'Save' : 'Save note'}
            </button>
            {hasSavedNote ? (
              <button type="button" onClick={cancelEditing} disabled={working} className="btn focus-ring">
                Cancel
              </button>
            ) : (
              body !== '' && (
                <button type="button" onClick={() => setBody('')} disabled={working} className="btn focus-ring">
                  Clear
                </button>
              )
            )}
            <span className={`ml-auto ${tooLong ? 'text-danger' : 'text-muted'}`}>
              {length.toLocaleString()} / {NOTE_MAX_LENGTH.toLocaleString()}
            </span>
          </div>
          <FormattingGuide id={`${uid}-guide`} />
        </>
      ) : (
        <>
          <div className="border border-rule px-3 py-2">
            {render ? (
              <div
                className="prose max-w-none text-ink dark:prose-invert prose-a:text-link"
                // Safe by construction: lib/markdown.ts escapes HTML, disables images
                // and allows only http, https and mailto links.
                dangerouslySetInnerHTML={{ __html: noteHtml }}
              />
            ) : (
              <p className="whitespace-pre-wrap">{savedBody}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={startEditing} disabled={working} className="btn focus-ring">
              Edit
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={working}
              className="btn focus-ring text-danger"
            >
              Delete
            </button>
          </div>
        </>
      )}

      <div role="status" aria-live="polite" className="min-h-5">
        {status.kind === 'ok' && <span className="text-ok">{status.message}</span>}
        {status.kind === 'working' && <span className="text-muted">Working…</span>}
        {editing && status.kind === 'idle' && dirty && !tooLong && (
          <span className="text-muted">Unsaved changes</span>
        )}
      </div>
      {editing && tooLong && (
        <p role="alert" className="text-danger">
          This note is {overBy.toLocaleString()} characters over the{' '}
          {NOTE_MAX_LENGTH.toLocaleString()} limit. Shorten it to save.
        </p>
      )}
      {status.kind === 'error' && (
        <p role="alert" className="text-danger">
          {status.message}
        </p>
      )}
    </section>
  )
}

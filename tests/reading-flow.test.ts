import { describe, expect, it, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import { confirmLeaveWithUnsavedNote, isShortcutEvent, isTypingTarget } from '@/lib/keys'
import { sendReadToggle } from '@/lib/read-toggle'

// REQ-KB-3: single-key shortcuts must never fire while typing a note.
describe('keyboard shortcuts ignore typing and modified keys', () => {
  const { document } = new JSDOM(
    '<body><textarea id="note"></textarea><input id="url"><select id="s"></select>' +
      '<div id="ce" contenteditable="true"><span id="inner">x</span></div><a id="link" href="#">t</a></body>'
  ).window
  const el = (id: string) => document.getElementById(id)
  const plain = { ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false }

  it.each(['note', 'url', 's', 'ce', 'inner'])('treats #%s as typing', (id) => {
    expect(isTypingTarget(el(id))).toBe(true)
    expect(isShortcutEvent({ ...plain, target: el(id) })).toBe(false)
  })

  it('handles keys on a link or the page body', () => {
    expect(isShortcutEvent({ ...plain, target: el('link') })).toBe(true)
    expect(isShortcutEvent({ ...plain, target: document.body })).toBe(true)
  })

  it.each(['ctrlKey', 'metaKey', 'altKey', 'defaultPrevented'] as const)('ignores keys with %s', (flag) => {
    expect(isShortcutEvent({ ...plain, [flag]: true, target: document.body })).toBe(false)
  })

  it('keeps shortcuts working after clicking a read checkbox or a button', () => {
    const { document: d } = new JSDOM('<input type="checkbox" id="c"><button id="b">x</button>').window
    expect(isShortcutEvent({ ...plain, target: d.getElementById('c') })).toBe(true)
    expect(isShortcutEvent({ ...plain, target: d.getElementById('b') })).toBe(true)
  })

  it('ignores page shortcuts while the help dialog is open', () => {
    const { document: d } = new JSDOM('<dialog open><p id="p">help</p></dialog>').window
    expect(isShortcutEvent({ ...plain, target: d.body })).toBe(false)
  })
})

// Data loss: client navigation skips beforeunload, so a note being edited must be confirmed away.
describe('leaving the entry page with an unsaved note', () => {
  it('asks only when a note has unsaved changes, and stays when the reader cancels', () => {
    const confirm = vi.fn(() => false)
    vi.stubGlobal('window', { confirm })
    const clean = new JSDOM('<section></section>').window.document
    const dirty = new JSDOM('<section data-unsaved-note="true"></section>').window.document
    expect(confirmLeaveWithUnsavedNote(clean)).toBe(true)
    expect(confirm).not.toHaveBeenCalled()
    expect(confirmLeaveWithUnsavedNote(dirty)).toBe(false)
    expect(confirm).toHaveBeenCalledWith('Discard your unsaved note?')
    vi.unstubAllGlobals()
  })
})

// REQ-OPT-1: an optimistic toggle must come back to the old state on failure.
describe('read toggle reverts on failure', () => {
  it('returns the new state on success, with the right method', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 200 }))
    await expect(sendReadToggle('e1', false, f as never)).resolves.toEqual({ ok: true, read: true })
    expect(f).toHaveBeenCalledWith('/api/entries/e1/read', { method: 'POST' })
    await expect(sendReadToggle('e1', true, f as never)).resolves.toEqual({ ok: true, read: false })
    expect(f).toHaveBeenLastCalledWith('/api/entries/e1/read', { method: 'DELETE' })
  })

  it.each([
    ['a server error', async () => new Response('{}', { status: 500 })],
    ['an expired session', async () => new Response('{}', { status: 401 })],
    ['a network failure', async () => { throw new TypeError('offline') }],
  ])('keeps the old state after %s', async (_name, impl) => {
    await expect(sendReadToggle('e1', false, vi.fn(impl) as never)).resolves.toEqual({ ok: false, read: false })
    await expect(sendReadToggle('e1', true, vi.fn(impl) as never)).resolves.toEqual({ ok: false, read: true })
  })
})

import { describe, expect, it, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import { isShortcutEvent, isTypingTarget } from '@/lib/keys'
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

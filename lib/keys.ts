const TEXT_INPUT_EXCLUDED = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color'])

/**
 * Single-key shortcuts must never fire while the reader is typing (note editor,
 * add-feed field) or using a browser or system shortcut. Checkboxes and buttons
 * are not typing: after clicking a read checkbox, j / k keep working.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).closest !== 'function') return false
  const el = target as HTMLElement
  if (el.isContentEditable) return true
  const field = el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
  if (!field) return false
  if (field.tagName === 'INPUT') {
    return !TEXT_INPUT_EXCLUDED.has(((field as HTMLInputElement).type || 'text').toLowerCase())
  }
  return true
}

/** True when a keydown should be handled as a plain shortcut key. */
export function isShortcutEvent(
  e: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'target' | 'defaultPrevented'>
): boolean {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return false
  // An open dialog (shortcut help) owns the keyboard; the page behind it does not.
  const doc = (e.target as Node | null)?.ownerDocument ?? (typeof document === 'undefined' ? null : document)
  return !doc?.querySelector('dialog[open]')
}

/**
 * Leaving the entry page by client navigation does not fire beforeunload, so
 * ask before discarding a note that is being edited. True means go ahead.
 */
export function confirmLeaveWithUnsavedNote(doc: Document = document): boolean {
  if (!doc.querySelector('[data-unsaved-note="true"]')) return true
  return window.confirm('Discard your unsaved note?')
}
/**
 * Flip an entry's read state on the server. Returns the state the reader
 * should see: the new state on success, the old one on any failure, so an
 * optimistic UI can revert.
 */
export async function sendReadToggle(
  entryId: string,
  currentlyRead: boolean,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; read: boolean }> {
  const next = !currentlyRead
  try {
    const res = await fetchImpl(`/api/entries/${encodeURIComponent(entryId)}/read`, {
      method: next ? 'POST' : 'DELETE',
    })
    return res.ok ? { ok: true, read: next } : { ok: false, read: currentlyRead }
  } catch {
    return { ok: false, read: currentlyRead }
  }
}

export function toggleFailedMessage(wantedRead: boolean): string {
  return wantedRead ? 'Could not mark as read. Try again.' : 'Could not mark as unread. Try again.'
}

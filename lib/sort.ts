// Queue and source page sort order (REQ-Q-3). Shared by server pages and the
// client toggle, so this file must stay free of server-only imports.

export type SortOrder = 'newest' | 'oldest'

export const SORT_COOKIE = 'readdo_sort'
export const DEFAULT_SORT: SortOrder = 'newest'

/** One year, so the choice persists across visits on this device. */
export const SORT_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/** Browser only: saves the choice on this device. The server reads it on the next render. */
export function saveSortChoice(order: SortOrder): void {
  const secure = window.location.protocol === 'https:' ? '; secure' : ''
  document.cookie = `${SORT_COOKIE}=${order}; path=/; max-age=${SORT_COOKIE_MAX_AGE}; samesite=lax${secure}`
}

/** Any value other than "oldest" (missing, tampered, old) means newest first. */
export function parseSort(value: string | undefined | null): SortOrder {
  return value === 'oldest' ? 'oldest' : DEFAULT_SORT
}

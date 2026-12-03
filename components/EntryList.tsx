import { EntryCard } from './EntryCard'
import type { EntryWithReadState } from '@/lib/db'

export function EntryList({
  entries,
}: {
  entries: (EntryWithReadState & { has_note?: boolean })[]
}) {
  return (
    <ul className="space-y-px divide-y divide-zinc-100 dark:divide-zinc-800">
      {entries.map((entry) => (
        <li key={entry.id}>
          <EntryCard entry={entry} hasNote={entry.has_note === true} />
        </li>
      ))}
    </ul>
  )
}

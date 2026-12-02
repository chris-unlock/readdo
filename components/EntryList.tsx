import { EntryCard } from './EntryCard'
import type { EntryWithReadState } from '@/lib/db'

export function EntryList({ entries }: { entries: EntryWithReadState[] }) {
  return (
    <ul className="space-y-px divide-y divide-zinc-100 dark:divide-zinc-800">
      {entries.map((entry) => (
        <li key={entry.id}>
          <EntryCard entry={entry} />
        </li>
      ))}
    </ul>
  )
}

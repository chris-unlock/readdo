'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { SignOutButton } from './SignOutButton'
import { ShortcutHelp } from './ShortcutHelp'
import { Wordmark } from './Wordmark'

export type SourceItem = { id: string; title: string; unread: number; failing: boolean }

const navLink =
  'focus-ring flex min-h-10 items-center justify-between gap-1.5 rounded-[2px] px-1.5 text-ink hover:bg-paper sm:px-2'

function Count({ n }: { n: number }) {
  if (n === 0) return null
  return <span className="shrink-0 font-bold">({n})</span>
}

/**
 * Classic reader frame: top bar, a left source list on wide screens, content
 * on the right. On phones the source list lives on /subscriptions instead.
 */
export function AppShell({
  email,
  sources,
  children,
}: {
  email: string
  sources: SourceItem[]
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const params = useSearchParams()
  const totalUnread = sources.reduce((n, s) => n + s.unread, 0)
  const withNotes = pathname === '/read' && params.get('filter') === 'notes'
  const current = (active: boolean) => (active ? { 'aria-current': 'page' as const } : {})
  const activeClass = (active: boolean) => (active ? ' bg-paper font-bold shadow-[inset_3px_0_0_var(--link)]' : '')

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <header className="border-t-4 border-b border-t-link border-b-rule bg-chrome">
        <div className="flex h-12 items-center justify-between gap-1 px-2 sm:gap-4 sm:px-3">
          {/* Owner decision: the Sources page stands in for a profile page for now. */}
          <Link href="/subscriptions" className="focus-ring inline-flex min-h-10 items-center rounded-[2px] text-lg font-bold tracking-tight sm:text-xl">
            <Wordmark />
          </Link>
          <nav aria-label="Main" className="flex items-center gap-0.5 whitespace-nowrap lg:hidden">
            <Link href="/" className={`${navLink}${activeClass(pathname === '/')}`} {...current(pathname === '/')}>
              Unread <Count n={totalUnread} />
            </Link>
            <Link href="/read" className={`${navLink}${activeClass(pathname === '/read')}`} {...current(pathname === '/read')}>
              Read
            </Link>
            <Link
              href="/subscriptions"
              className={`${navLink}${activeClass(pathname.startsWith('/subscriptions'))}`}
              {...current(pathname === '/subscriptions')}
            >
              Sources
            </Link>
          </nav>
          <details className="relative">
            <summary className="focus-ring flex min-h-10 cursor-pointer list-none items-center rounded-[2px] px-1 text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
              <span className="hidden max-w-[220px] truncate md:inline">{email}</span>
              <span className="md:hidden">Account</span>
              <span aria-hidden="true" className="ml-1 hidden text-[10px] sm:inline">▼</span>
            </summary>
            <div className="absolute right-0 z-10 mt-1 min-w-48 border border-rule bg-paper p-2">
              <p className="truncate px-1 pb-1 text-muted md:hidden">{email}</p>
              <Link href="/about" className="focus-ring flex min-h-10 items-center rounded-[2px] hover:underline">
                About Readdo
              </Link>
              <SignOutButton />
            </div>
          </details>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="hidden w-60 shrink-0 border-r border-rule bg-chrome lg:block">
          <nav aria-label="Library" className="sticky top-0 space-y-4 p-2">
            <ul>
              <li>
                <Link href="/" className={`${navLink}${activeClass(pathname === '/')}`} {...current(pathname === '/')}>
                  <span>All unread</span>
                  <Count n={totalUnread} />
                </Link>
              </li>
              <li>
                <Link
                  href="/read"
                  className={`${navLink}${activeClass(pathname === '/read' && !withNotes)}`}
                  {...current(pathname === '/read' && !withNotes)}
                >
                  Read
                </Link>
              </li>
              <li>
                <Link
                  href="/read?filter=notes"
                  className={`${navLink}${activeClass(withNotes)}`}
                  {...current(withNotes)}
                >
                  Notes
                </Link>
              </li>
            </ul>

            <div>
              <h2 className="flex min-h-10 items-center justify-between px-2 font-bold">
                <Link href="/subscriptions" className="focus-ring inline-flex min-h-10 items-center rounded-[2px] hover:underline">
                  Sources
                </Link>
                <Link
                  href="/subscriptions"
                  className="focus-ring inline-flex min-h-10 items-center rounded-[2px] font-normal text-link hover:underline"
                >
                  Add
                </Link>
              </h2>
              <ul className="pl-3">
                {sources.map((s) => {
                  const href = `/subscriptions/${s.id}`
                  const active = pathname === href
                  return (
                    <li key={s.id}>
                      <Link href={href} className={`${navLink}${activeClass(active)}`} {...current(active)}>
                        <span className={`truncate ${s.unread > 0 ? 'font-bold' : ''}`}>
                          {s.title}
                          {s.failing && (<><span aria-hidden="true" className="text-danger"> !</span><span className="sr-only"> (last refresh failed)</span></>)}
                        </span>
                        <Count n={s.unread} />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
            <div className="border-t border-rule px-2 pt-2 text-muted">
              <ShortcutHelp />
            </div>
          </nav>
        </aside>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  )
}

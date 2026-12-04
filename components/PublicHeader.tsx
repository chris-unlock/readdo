import Link from 'next/link'
import { Wordmark } from './Wordmark'

/** Top bar for pages outside the reader (sign in, about). Same frame as AppShell. */
export function PublicHeader({ link }: { link: { href: string; label: string } }) {
  return (
    <header className="border-t-4 border-b border-t-link border-b-rule bg-chrome">
      <div className="flex h-12 items-center justify-between gap-4 px-2 sm:px-3">
        <Link href="/" className="focus-ring inline-flex min-h-10 items-center rounded-[2px] text-lg font-bold tracking-tight sm:text-xl">
          <Wordmark />
        </Link>
        <Link href={link.href} className="focus-ring inline-flex min-h-10 items-center rounded-[2px] px-1 text-muted hover:text-ink">
          {link.label}
        </Link>
      </div>
    </header>
  )
}

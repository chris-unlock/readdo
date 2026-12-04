import Link from 'next/link'
import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { PublicHeader } from '@/components/PublicHeader'

const title = 'About — Readdo'
const description = 'Bringing a little of the old internet back.'

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, url: '/about' },
  twitter: { title, description },
}

const link = 'focus-ring rounded-[2px]'

// Public: the proxy lets signed-out visitors through. The way back depends on
// whether there is a session.
export default async function AboutPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const back = user ? { href: '/', label: 'Back to reader' } : { href: '/login', label: 'Sign in' }

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <PublicHeader link={back} />
      <main className="w-full px-3 py-8 sm:px-6 sm:py-16 lg:py-24">
        <article className="article-body mx-auto">
          <h1 className="text-2xl font-bold leading-tight tracking-tight mt-0 mb-4">
            Bringing a little of the old internet back.
          </h1>
          <p>
            There was a time when keeping up with the things that interested you on the internet was
            simple. You chose the people and publications you wanted to follow, and when they published
            something new, it appeared in your reader. Google Reader was many people&rsquo;s favorite way
            to do this.
          </p>
          <p>
            After Reader, came the feed. And with it, we gave up two important things. We surrendered our
            agency to algorithms that decide what we should see. And we lost our limits: where once we
            could finish reading, now we can scroll forever in search of the perfect dopamine spike.
          </p>
          <p>
            Readdo is a modest alternative. Choose your own sources. Read what&rsquo;s new, in
            chronological order. Save a few thoughts about what you&rsquo;ve read, if you&rsquo;d like.
            And when you&rsquo;re caught up, go <em>do</em> something.
          </p>
          <p>
            I was inspired to build Readdo by the{' '}
            <a className={link} href="https://kiroween.devpost.com/">
              Kiroween 2026 Resurrection Challenge
            </a>
            , which invited developers to bring dead technology back to life. Google Reader struck me as
            one piece of old technology that didn&rsquo;t deserve its{' '}
            <a className={link} href="https://killedbygoogle.com/">
              early grave
            </a>
            .
          </p>
          <p>
            But this isn&rsquo;t just an exercise in nostalgia. I believe there&rsquo;s something worth
            preserving in some of these old design choices, and that perhaps we should be more deliberate
            about what the tools we build today optimize for.
          </p>
          <p>
            I&rsquo;d like to see more technology that helps us do what we set out to do, and is perfectly
            happy to let us leave when we&rsquo;re done. That&rsquo;s readdo.
          </p>
          <p className="border-t border-rule pt-4 text-[14px]">
            <Link className={link} href={back.href}>
              {back.label}
            </Link>
          </p>
        </article>
      </main>
    </div>
  )
}

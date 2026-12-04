import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getSubscriptions, getUnreadCounts } from '@/lib/db'
import { AppShell, type SourceItem } from '@/components/AppShell'
import { displaySourceTitle } from '@/lib/source-title'

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  // The source list is navigation: if it fails, pages still render.
  const [subscriptions, counts] = await Promise.all([
    getSubscriptions(supabase).catch(() => []),
    getUnreadCounts(supabase).catch(() => ({}) as Record<string, number>),
  ])
  const sources: SourceItem[] = subscriptions.map((s) => ({
    id: s.id,
    title: displaySourceTitle(s.title, s.site_url, s.feed_url),
    unread: counts[s.id] ?? 0,
    failing: Boolean(s.last_error),
  }))

  return (
    <Suspense>
      <AppShell email={user.email ?? ''} sources={sources}>
        <div className="mx-auto w-full max-w-4xl px-3 py-4 lg:px-6">{children}</div>
      </AppShell>
    </Suspense>
  )
}

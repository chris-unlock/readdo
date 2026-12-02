import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { NavBar } from '@/components/NavBar'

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

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-zinc-950">
      <NavBar userEmail={user.email ?? ''} />
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8">
        {children}
      </main>
    </div>
  )
}

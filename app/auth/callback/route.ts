import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { loginErrorFor } from '@/lib/auth-confirm'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/'
  // Links from emails sent before /auth/confirm existed still land here.
  // Supabase reports a spent or expired link as ?error_code=otp_expired.
  let errorCode = searchParams.get('error_code') ?? undefined

  if (code) {
    const cookieStore = await cookies()
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          },
        },
      }
    )

    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`)
    }
    errorCode = error.code
  }

  // Never log the code or the address.
  console.error('Sign-in callback failed', { code: errorCode ?? 'missing_code' })
  return NextResponse.redirect(`${origin}/login?error=${loginErrorFor(errorCode)}`)
}

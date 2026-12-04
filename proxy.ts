import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// Install metadata and the share image must load without a session: a redirect
// to /login breaks "Add to home screen" and link previews. The matcher below already skips these; this check
// keeps them public if the matcher is ever widened.
function isPublicAsset(pathname: string) {
  return (
    pathname === '/manifest.webmanifest' ||
    /^\/(?:icon|apple-icon|opengraph-image)(?:\/[^/]+)?$/.test(pathname)
  )
}

export async function proxy(request: NextRequest) {
  if (isPublicAsset(request.nextUrl.pathname)) return NextResponse.next()

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session — required for Server Components to pick up updated tokens
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  // API routes answer 401 themselves. Redirecting them would hand a JSON client
  // the login page's HTML instead of an error it can show.
  if (pathname.startsWith('/api/')) return supabaseResponse

  // Redirect unauthenticated users away from protected routes
  // /about is public; it picks its own way back from the session.
  if (!user && pathname !== '/login' && pathname !== '/about' && !pathname.startsWith('/auth')) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // Redirect authenticated users away from login
  if (user && pathname === '/login') {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static, _next/image (Next.js internals)
     * - favicon.ico, public assets
     * - manifest.webmanifest, generated icon, apple-icon and opengraph-image routes
     */
    '/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest$|icon(?:/[^/]+)?$|apple-icon(?:/[^/]+)?$|opengraph-image(?:/[^/]+)?$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}

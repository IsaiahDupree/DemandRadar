import { type NextRequest, NextResponse } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { publicPages } from '@/lib/site-metadata'

const publicPaths = new Set([
  ...Object.keys(publicPages), '/robots.txt', '/sitemap.xml', '/opengraph-image', '/twitter-image',
])

const sessionCheckedByRoute = new Set([
  '/api/ads/advertisers', '/api/ads/rescore', '/api/ads/sessions', '/api/ads/trends',
  '/api/ads/winners', '/api/scrape/ad-library',
])

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (publicPaths.has(pathname) || sessionCheckedByRoute.has(pathname)) return NextResponse.next()
  return await updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - api/v1 (external API — uses Bearer API key auth, not session auth)
     */
    '/((?!_next/static|_next/image|favicon.ico|api/v1|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}

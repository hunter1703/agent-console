import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const DEMO_ROUTE_PREFIXES = [
  '/chat-demo',
  '/glass-demo',
  '/markdown-demo',
  '/planning-demo',
  '/schema-demo',
  '/accessibility-poc',
] as const

/**
 * Blocks developer demo routes with a true HTTP 404 response outside development builds.
 */
export function proxy(request: NextRequest) {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.rewrite(new URL('/__dev-only-404__', request.url), { status: 404 })
  }
  return NextResponse.next()
}

export const config = {
  matcher: [
    '/chat-demo/:path*',
    '/glass-demo/:path*',
    '/markdown-demo/:path*',
    '/planning-demo/:path*',
    '/schema-demo/:path*',
    '/accessibility-poc/:path*',
  ],
}

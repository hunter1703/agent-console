/**
 * Route matching helpers for layout and navigation components.
 */

/**
 * Checks whether `pathname` matches `prefix` exactly or as a path segment prefix
 * (e.g. `/session` matches `/session` and `/session/123`, but not `/sessions`).
 */
export function matchesRoutePrefix(pathname: string | null | undefined, prefix: string): boolean {
  if (!pathname) return false
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

/**
 * Returns true on immersive chat/session routes (`/chat`, `/chat/*`, `/session/*`),
 * where the global header is hidden and the floating dashboard button is shown.
 */
export function isChatOrSessionRoute(pathname: string | null | undefined): boolean {
  return matchesRoutePrefix(pathname, '/chat') || matchesRoutePrefix(pathname, '/session')
}

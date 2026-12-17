import { ReactNode } from 'react'
import { notFound } from 'next/navigation'

/**
 * Route layout guard that restricts developer demo pages to development builds,
 * returning a 404 in production and test environments.
 */
export function DevOnlyLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV !== 'development') {
    notFound()
  }
  return <>{children}</>
}

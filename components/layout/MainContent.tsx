'use client'

import { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils/cn'
import { isChatOrSessionRoute } from '@/lib/utils/routes'

/**
 * Main layout container that reserves bottom space on phones for the
 * fixed mobile tab bar whenever the navigation chrome is visible.
 */
export function MainContent({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const showMobileTabPadding = !isChatOrSessionRoute(pathname)

  return (
    <main
      id="main-content"
      className={cn('flex-1', showMobileTabPadding && 'pb-20 md:pb-0')}
    >
      {children}
    </main>
  )
}

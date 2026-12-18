'use client'

/**
 * Header Component
 *
 * Desktop top navigation bar (>= 768px) and mobile bottom tab bar (< 768px)
 * with a "More" sheet for secondary routes and appearance settings.
 */

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Home,
  Users,
  History,
  Database,
  Plug,
  MessageSquare,
  CheckCircle2,
  Sparkles,
  MoreHorizontal,
  Plus,
  X,
} from 'lucide-react'

import { ThemeToggle } from '@/components/common/ThemeToggle'
import { springPresets } from '@/lib/constants/animations'
import { useReducedMotion } from '@/lib/hooks/useReducedMotion'
import { useTheme } from '@/lib/hooks/useTheme'
import { useInterruptStore } from '@/lib/stores/interruptStore'
import { cn } from '@/lib/utils/cn'
import { isChatOrSessionRoute, matchesRoutePrefix } from '@/lib/utils/routes'

const desktopNavigationItems = [
  {
    name: 'Home',
    href: '/dashboard',
    icon: Home,
  },
  {
    name: 'Approvals',
    href: '/approvals',
    icon: CheckCircle2,
  },
  {
    name: 'Memory',
    href: '/memory',
    icon: Sparkles,
  },
  {
    name: 'Sessions',
    href: '/sessions',
    icon: History,
  },
  {
    name: 'Agents',
    href: '/agents',
    icon: Users,
  },
  {
    name: 'Models',
    href: '/models',
    icon: Database,
  },
  {
    name: 'Connections',
    href: '/connections',
    icon: Plug,
  },
] as const

const mobileTabItems = [
  {
    name: 'Home',
    href: '/dashboard',
    icon: Home,
  },
  {
    name: 'Chats',
    href: '/sessions',
    icon: MessageSquare,
  },
  {
    name: 'Approvals',
    href: '/approvals',
    icon: CheckCircle2,
  },
  {
    name: 'Memory',
    href: '/memory',
    icon: Sparkles,
  },
] as const

const moreMenuItems = [
  {
    name: 'Agents',
    description: 'Browse and customize your assistants',
    href: '/agents',
    icon: Users,
  },
  {
    name: 'New Chat',
    description: 'Start a fresh conversation',
    href: '/chat',
    icon: Plus,
  },
  {
    name: 'Connected Apps',
    description: 'Manage Gmail, Calendar, and tools',
    href: '/connections',
    icon: Plug,
  },
  {
    name: 'AI Models',
    description: 'Configure available models',
    href: '/models',
    icon: Database,
  },
] as const

export function Header() {
  const pathname = usePathname()
  const router = useRouter()
  const { theme } = useTheme()
  const { prefersReducedMotion } = useReducedMotion()
  const pendingApprovalCount = useInterruptStore(state => state.pendingCount)
  const [moreOpen, setMoreOpen] = useState(false)

  const isActive = (href: string) => {
    if (href === '/dashboard') {
      return pathname === '/' || matchesRoutePrefix(pathname, '/dashboard')
    }
    return matchesRoutePrefix(pathname, href)
  }

  const isMoreRouteActive = moreMenuItems.some(item => matchesRoutePrefix(pathname, item.href))

  useEffect(() => {
    if (!moreOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [moreOpen])

  // Hide navigation chrome on immersive chat and single-session views
  if (isChatOrSessionRoute(pathname)) {
    return null
  }

  const navigateTo = (href: string) => {
    setMoreOpen(false)
    router.push(href)
  }

  const tapScale = prefersReducedMotion ? undefined : { scale: 0.96 }
  const hoverScale = prefersReducedMotion ? undefined : { scale: 1.05 }

  return (
    <>
      {/* Desktop Top Header (>= 768px) */}
      <header className="hidden md:block sticky top-0 z-40 border-b border-border-subtle bg-surface/80 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-center h-16">
            <nav className="flex flex-wrap items-center justify-center gap-1" aria-label="Main navigation">
              {desktopNavigationItems.map((item) => {
                const Icon = item.icon
                const active = isActive(item.href)

                return (
                  <motion.a
                    key={item.name}
                    href={item.href}
                    whileHover={hoverScale}
                    whileTap={tapScale}
                    onClick={(e) => {
                      e.preventDefault()
                      navigateTo(item.href)
                    }}
                    className={cn(
                      'flex items-center gap-2 px-3 lg:px-4 py-2 min-h-11 rounded-md text-sm font-medium transition-colors whitespace-nowrap',
                      active
                        ? 'bg-primary/10 text-primary'
                        : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                    )}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{item.name}</span>
                    {item.href === '/approvals' && pendingApprovalCount > 0 && (
                      <span
                        data-testid="desktop-approvals-badge"
                        aria-label={`${pendingApprovalCount} pending approvals`}
                        className="min-w-5 h-5 px-1.5 rounded-full bg-primary text-stone-950 dark:text-zinc-950 text-[11px] font-bold leading-5 text-center"
                      >
                        {pendingApprovalCount > 99 ? '99+' : pendingApprovalCount}
                      </span>
                    )}
                  </motion.a>
                )
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Mobile "More" Sheet (< 768px) */}
      <AnimatePresence>
        {moreOpen && (
          <div className="md:hidden fixed inset-0 z-40 flex flex-col justify-end">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
              transition={prefersReducedMotion ? { duration: 0 } : springPresets.default}
              onClick={() => setMoreOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-xs"
              aria-hidden="true"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="More navigation and settings"
              initial={prefersReducedMotion ? false : { y: '100%' }}
              animate={{ y: 0 }}
              exit={prefersReducedMotion ? undefined : { y: '100%' }}
              transition={prefersReducedMotion ? { duration: 0 } : springPresets.snappy}
              className="relative z-10 mb-16 mx-2 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold text-text-primary">More</h2>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close more menu"
                  className="min-w-11 min-h-11 flex items-center justify-center rounded-full text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-1">
                {moreMenuItems.map((item) => {
                  const Icon = item.icon
                  const active = isActive(item.href)

                  return (
                    <a
                      key={item.name}
                      href={item.href}
                      onClick={(e) => {
                        e.preventDefault()
                        navigateTo(item.href)
                      }}
                      className={cn(
                        'flex items-center gap-3 w-full min-h-11 px-3 py-2.5 rounded-xl transition-colors',
                        active
                          ? 'bg-primary/10 text-primary'
                          : 'text-text-primary hover:bg-surface-hover'
                      )}
                      aria-current={active ? 'page' : undefined}
                    >
                      <Icon size={20} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium">{item.name}</div>
                        <div className="text-xs text-text-tertiary truncate">{item.description}</div>
                      </div>
                    </a>
                  )
                })}
              </div>

              <div className="mt-3 pt-3 border-t border-border-subtle flex items-center justify-between gap-3 px-3 py-1">
                <div>
                  <div className="text-sm font-medium text-text-primary">Appearance</div>
                  <div className="text-xs text-text-tertiary">
                    {theme === 'dark' ? 'Dark mode' : 'Light mode'}
                  </div>
                </div>
                <ThemeToggle />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Bottom Tab Bar (< 768px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border-subtle bg-surface/95 backdrop-blur-md"
      >
        <div className="flex items-stretch justify-around h-16 px-1">
          {mobileTabItems.map((item) => {
            const Icon = item.icon
            const active = !moreOpen && isActive(item.href)

            return (
              <a
                key={item.name}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault()
                  navigateTo(item.href)
                }}
                className={cn(
                  'flex-1 min-w-11 min-h-11 flex flex-col items-center justify-center gap-1 rounded-lg px-1 transition-colors',
                  active
                    ? 'text-primary font-semibold'
                    : 'text-text-secondary hover:text-text-primary'
                )}
                aria-current={active ? 'page' : undefined}
              >
                <span className="relative inline-flex">
                  <Icon size={20} aria-hidden="true" />
                  {item.href === '/approvals' && pendingApprovalCount > 0 && (
                    <span
                      data-testid="approvals-badge"
                      aria-label={`${pendingApprovalCount} pending approvals`}
                      className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-primary text-white text-[10px] font-bold leading-4 text-center"
                    >
                      {pendingApprovalCount > 99 ? '99+' : pendingApprovalCount}
                    </span>
                  )}
                </span>
                <span className="text-xs leading-none truncate max-w-full">{item.name}</span>
              </a>
            )
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(prev => !prev)}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            aria-label="More options"
            className={cn(
              'flex-1 min-w-11 min-h-11 flex flex-col items-center justify-center gap-1 rounded-lg px-1 transition-colors cursor-pointer',
              moreOpen || isMoreRouteActive
                ? 'text-primary font-semibold'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            <MoreHorizontal size={20} aria-hidden="true" />
            <span className="text-xs leading-none">More</span>
          </button>
        </div>
      </nav>
    </>
  )
}

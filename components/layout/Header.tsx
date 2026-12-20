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
  LogOut,
  Loader2,
} from 'lucide-react'

import { ThemeToggle } from '@/components/common/ThemeToggle'
import { springPresets } from '@/lib/constants/animations'
import { useReducedMotion } from '@/lib/hooks/useReducedMotion'
import { useTheme } from '@/lib/hooks/useTheme'
import { useAuthStore } from '@/lib/store/auth'
import { useChatStore } from '@/lib/store/chat'
import { useUIStore } from '@/lib/store/ui'
import { useInterruptStore } from '@/lib/stores/interruptStore'
import { cn } from '@/lib/utils/cn'
import { isChatOrSessionRoute, matchesRoutePrefix } from '@/lib/utils/routes'
import { getUserFirstName } from '@/lib/utils/starterPrompts'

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
  const user = useAuthStore(state => state.user)
  const logout = useAuthStore(state => state.logout)
  const addToast = useUIStore(state => state.addToast)
  const pendingApprovalCount = useInterruptStore(state => state.pendingCount)
  const [moreOpen, setMoreOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const displayFirstName = getUserFirstName(user)
  const userInitial = displayFirstName ? displayFirstName.charAt(0).toUpperCase() : 'U'

  const isActive = (href: string) => {
    if (href === '/dashboard') {
      return pathname === '/' || matchesRoutePrefix(pathname, '/dashboard')
    }
    return matchesRoutePrefix(pathname, href)
  }

  const isMoreRouteActive = moreMenuItems.some(item => matchesRoutePrefix(pathname, item.href))

  useEffect(() => {
    setMoreOpen(false)
  }, [pathname])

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

  // Hide navigation chrome on login, immersive chat, and single-session views
  if (matchesRoutePrefix(pathname, '/login') || isChatOrSessionRoute(pathname)) {
    return null
  }

  const navigateTo = (href: string) => {
    setMoreOpen(false)
    router.push(href)
  }

  const handleLogout = async () => {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    setMoreOpen(false)
    try {
      await logout()
      useChatStore.getState().clearAllSessions()
      useInterruptStore.getState().clearInterrupts()
      addToast({
        type: 'success',
        title: 'Signed out',
        message: 'You have been logged out safely.',
      })
      router.replace('/login')
    } finally {
      setIsLoggingOut(false)
    }
  }

  const tapScale = prefersReducedMotion ? undefined : { scale: 0.96 }
  const hoverScale = prefersReducedMotion ? undefined : { scale: 1.05 }

  return (
    <>
      {/* Desktop Top Header (>= 768px) */}
      <header className="hidden md:block sticky top-0 z-40 border-b border-border-subtle bg-surface/80 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 h-16">
            <nav className="flex items-center gap-0.5 lg:gap-1 min-w-0" aria-label="Main navigation">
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
                      'flex items-center gap-1.5 lg:gap-2 px-2.5 lg:px-3.5 py-2 min-h-11 rounded-md text-[13px] lg:text-sm font-medium transition-colors whitespace-nowrap',
                      active
                        ? 'bg-amber-500/15 text-amber-800 dark:bg-primary/15 dark:text-primary'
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
                        className="min-w-5 h-5 px-1.5 rounded-full bg-primary text-text-inverse text-[11px] font-bold leading-5 text-center"
                      >
                        {pendingApprovalCount > 99 ? '99+' : pendingApprovalCount}
                      </span>
                    )}
                  </motion.a>
                )
              })}
            </nav>

            <div className="flex items-center gap-2 flex-shrink-0 pl-2 border-l border-border-subtle">
              {displayFirstName && (
                <div
                  className="hidden xl:flex items-center gap-2 pr-1"
                  title={typeof user?.email === 'string' ? user.email : displayFirstName}
                >
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-full inline-flex items-center justify-center text-xs font-semibold bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-400/20 dark:text-amber-100 dark:border-amber-300/40"
                  >
                    {userInitial}
                  </span>
                  <span className="text-sm font-medium text-text-primary max-w-28 truncate">
                    {displayFirstName}
                  </span>
                </div>
              )}

              <motion.button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                whileHover={isLoggingOut ? undefined : hoverScale}
                whileTap={isLoggingOut ? undefined : tapScale}
                aria-label={isLoggingOut ? 'Signing out' : 'Log out'}
                className={cn(
                  'inline-flex items-center gap-2 px-3.5 min-h-11 rounded-full',
                  'text-[13px] lg:text-sm font-medium whitespace-nowrap',
                  'border border-border-subtle bg-background/80 text-text-secondary',
                  'hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300 hover:border-red-400/40',
                  'transition-colors cursor-pointer',
                  'disabled:opacity-60 disabled:cursor-not-allowed'
                )}
              >
                {isLoggingOut ? (
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut size={15} aria-hidden="true" />
                )}
                <span>{isLoggingOut ? 'Signing out…' : 'Log out'}</span>
              </motion.button>
            </div>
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
                          ? 'bg-amber-500/15 text-amber-800 dark:bg-primary/15 dark:text-primary'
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

              <div className="mt-3 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className={cn(
                    'flex items-center justify-between gap-3 w-full min-h-11 px-3 py-2.5 rounded-xl',
                    'border border-red-300/70 dark:border-red-400/30 bg-red-500/10 text-red-700 dark:text-red-300 hover:bg-red-500/15',
                    'transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isLoggingOut ? (
                      <Loader2 size={18} className="animate-spin flex-shrink-0" aria-hidden="true" />
                    ) : (
                      <LogOut size={18} className="flex-shrink-0" aria-hidden="true" />
                    )}
                    <div className="text-left min-w-0">
                      <div className="text-sm font-semibold">
                        {isLoggingOut ? 'Signing out…' : 'Log out'}
                      </div>
                      <div className="text-xs opacity-85 truncate">
                        {displayFirstName
                          ? `Signed in as ${displayFirstName}`
                          : 'Sign out of this device'}
                      </div>
                    </div>
                  </div>
                </button>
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
                    ? 'bg-amber-500/15 text-amber-800 dark:bg-primary/15 dark:text-primary font-semibold'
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
                      className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-primary text-text-inverse text-[10px] font-bold leading-4 text-center"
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
                ? 'bg-amber-500/15 text-amber-800 dark:bg-primary/15 dark:text-primary font-semibold'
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

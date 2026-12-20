import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { Header } from '../Header'
import { FloatingDashboardButton } from '../FloatingDashboardButton'
import { FloatingThemeToggle } from '../FloatingThemeToggle'
import { useAuthStore } from '@/lib/store/auth'
import { useInterruptStore } from '@/lib/stores/interruptStore'

const mockUsePathname = vi.fn<() => string>()
const mockPush = vi.fn()
const mockReplace = vi.fn()
const mockToggleTheme = vi.fn()

vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}))

vi.mock('@/lib/hooks/useTheme', () => ({
  useTheme: () => ({
    theme: 'light',
    setTheme: vi.fn(),
    toggleTheme: mockToggleTheme,
  }),
}))

vi.mock('framer-motion', () => {
  const MOTION_PROPS = new Set([
    'whileHover',
    'whileTap',
    'initial',
    'animate',
    'exit',
    'transition',
  ])

  const createMotionComponent = (tag: string) => {
    const MotionComponent = React.forwardRef<HTMLElement, Record<string, unknown>>(
      ({ children, ...rest }, ref) => {
        const domProps = Object.fromEntries(
          Object.entries(rest).filter(([key]) => !MOTION_PROPS.has(key))
        )
        return React.createElement(tag, { ...domProps, ref }, children as React.ReactNode)
      }
    )
    MotionComponent.displayName = `motion.${tag}`
    return MotionComponent
  }

  return {
    motion: new Proxy(
      {},
      {
        get: (_target, prop: string) => createMotionComponent(prop),
      }
    ),
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  }
})

describe('Header, mobile tab bar, and floating controls', () => {
  beforeEach(() => {
    mockUsePathname.mockReset()
    mockPush.mockReset()
    mockReplace.mockReset()
    mockToggleTheme.mockReset()
    useInterruptStore.getState().clearInterrupts()
    useAuthStore.setState({
      isAuthenticated: true,
      isChecking: false,
      user: { id: 'u1', displayName: 'Megh Thakkar' },
      roleIds: ['user'],
      logout: vi.fn().mockResolvedValue(undefined),
    })
  })

  it('renders desktop header and phone bottom tab bar on /sessions', () => {
    mockUsePathname.mockReturnValue('/sessions')

    render(
      <>
        <Header />
        <FloatingDashboardButton />
      </>
    )

    const banner = screen.getByRole('banner')
    expect(banner).toHaveClass('hidden', 'md:block')
    expect(within(banner).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/dashboard')
    expect(within(banner).queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument()
    expect(within(banner).getByRole('link', { name: 'Approvals' })).toHaveAttribute('href', '/approvals')
    expect(within(banner).getByRole('link', { name: 'Memory' })).toHaveAttribute('href', '/memory')
    const sessionsLink = within(banner).getByRole('link', { name: 'Sessions' })
    expect(sessionsLink).toHaveAttribute('aria-current', 'page')

    const mobileNav = screen.getByRole('navigation', { name: 'Mobile navigation' })
    expect(mobileNav).toHaveClass('md:hidden')
    expect(within(mobileNav).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/dashboard')
    expect(within(mobileNav).getByRole('link', { name: 'Chats' })).toHaveAttribute('href', '/sessions')
    expect(within(mobileNav).getByRole('link', { name: 'Approvals' })).toHaveAttribute('href', '/approvals')
    expect(within(mobileNav).getByRole('link', { name: 'Memory' })).toHaveAttribute('href', '/memory')
    expect(within(mobileNav).getByRole('button', { name: 'More options' })).toBeInTheDocument()

    expect(screen.queryByRole('button', { name: 'Go to Dashboard' })).not.toBeInTheDocument()
  })

  it('opens More sheet with secondary links and theme toggle on mobile', async () => {
    const user = userEvent.setup()
    mockUsePathname.mockReturnValue('/dashboard')

    render(<Header />)

    await user.click(screen.getByRole('button', { name: 'More options' }))

    const dialog = screen.getByRole('dialog', { name: 'More navigation and settings' })
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /Agents/i })).toHaveAttribute('href', '/agents')
    expect(within(dialog).getByRole('link', { name: /Connected Apps/i })).toHaveAttribute('href', '/connections')
    expect(within(dialog).getByRole('link', { name: /AI Models/i })).toHaveAttribute('href', '/models')

    const themeButton = within(dialog).getByRole('button', { name: 'Toggle theme' })
    await user.click(themeButton)
    expect(mockToggleTheme).toHaveBeenCalledTimes(1)
  })

  it('hides Header and marks floating buttons desktop-only on /session/[sessionId]', () => {
    mockUsePathname.mockReturnValue('/session/session-123')

    const { container } = render(
      <>
        <Header />
        <FloatingThemeToggle />
        <FloatingDashboardButton />
      </>
    )

    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to Dashboard' })).toBeInTheDocument()

    const hiddenDesktopOnlyWrappers = container.querySelectorAll('.hidden.md\\:block')
    expect(hiddenDesktopOnlyWrappers.length).toBe(2)
  })

  it('hides Header and renders desktop-only floating dashboard button on /chat/[agentId]', () => {
    mockUsePathname.mockReturnValue('/chat/agent-1')

    render(
      <>
        <Header />
        <FloatingDashboardButton />
      </>
    )

    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to Dashboard' })).toBeInTheDocument()
  })

  it('shows pending approval badge count on mobile and desktop Approvals tabs', () => {
    mockUsePathname.mockReturnValue('/dashboard')
    useInterruptStore.getState().addInterrupt({
      id: 'int-badge-1',
      sessionId: 'sess-1',
      type: 'DECISION',
      question: 'Post this on Instagram?',
      status: 'pending',
      createdAt: '2026-12-17T12:00:00Z',
    })

    render(<Header />)

    expect(screen.getByTestId('approvals-badge')).toHaveTextContent('1')
    expect(screen.getByTestId('desktop-approvals-badge')).toHaveTextContent('1')
  })

  it('logs out cleanly from the desktop header button and redirects to /login', async () => {
    const user = userEvent.setup()
    const logoutSpy = vi.fn().mockResolvedValue(undefined)
    useAuthStore.setState({ logout: logoutSpy })
    mockUsePathname.mockReturnValue('/dashboard')

    render(<Header />)

    const banner = screen.getByRole('banner')
    await user.click(within(banner).getByRole('button', { name: 'Log out' }))

    expect(logoutSpy).toHaveBeenCalledTimes(1)
    expect(mockReplace).toHaveBeenCalledWith('/login')
  })

  it('logs out cleanly from the mobile More sheet and hides Header on /login', async () => {
    const user = userEvent.setup()
    const logoutSpy = vi.fn().mockResolvedValue(undefined)
    useAuthStore.setState({ logout: logoutSpy })
    mockUsePathname.mockReturnValue('/dashboard')

    const { rerender } = render(<Header />)

    await user.click(screen.getByRole('button', { name: 'More options' }))
    const dialog = screen.getByRole('dialog', { name: 'More navigation and settings' })
    expect(within(dialog).getByText('Signed in as Megh')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: /Log out/i }))
    expect(logoutSpy).toHaveBeenCalledTimes(1)
    expect(mockReplace).toHaveBeenCalledWith('/login')

    mockUsePathname.mockReturnValue('/login')
    rerender(<Header />)
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).not.toBeInTheDocument()
  })

  it('closes the mobile More sheet automatically when pathname changes', async () => {
    const user = userEvent.setup()
    mockUsePathname.mockReturnValue('/dashboard')

    const { rerender } = render(<Header />)
    await user.click(screen.getByRole('button', { name: 'More options' }))
    expect(screen.getByRole('dialog', { name: 'More navigation and settings' })).toBeInTheDocument()

    mockUsePathname.mockReturnValue('/sessions')
    rerender(<Header />)
    expect(screen.queryByRole('dialog', { name: 'More navigation and settings' })).not.toBeInTheDocument()
  })

  it('uses warm amber accent styles on active desktop and mobile nav items', () => {
    mockUsePathname.mockReturnValue('/dashboard')

    render(<Header />)

    const desktopNav = screen.getByRole('navigation', { name: 'Main navigation' })
    const desktopActive = within(desktopNav).getByRole('link', { name: 'Home' })
    expect(desktopActive).toHaveAttribute('aria-current', 'page')
    expect(desktopActive).toHaveClass('text-amber-800')
    expect(desktopActive).toHaveClass('dark:text-primary')

    const mobileNav = screen.getByRole('navigation', { name: 'Mobile navigation' })
    const mobileActive = within(mobileNav).getByRole('link', { name: 'Home' })
    expect(mobileActive).toHaveAttribute('aria-current', 'page')
    expect(mobileActive).toHaveClass('text-amber-800')
    expect(mobileActive).toHaveClass('dark:text-primary')
  })
})

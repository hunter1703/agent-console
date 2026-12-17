import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import React from 'react'
import { Header } from '../Header'
import { FloatingDashboardButton } from '../FloatingDashboardButton'

const mockUsePathname = vi.fn<() => string>()
const mockPush = vi.fn()

vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ push: mockPush }),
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
  }
})

describe('Header and FloatingDashboardButton route visibility', () => {
  beforeEach(() => {
    mockUsePathname.mockReset()
    mockPush.mockReset()
  })

  it('renders Header with Sessions marked active and hides FloatingDashboardButton on /sessions', () => {
    mockUsePathname.mockReturnValue('/sessions')

    render(
      <>
        <Header />
        <FloatingDashboardButton />
      </>
    )

    expect(screen.getByRole('banner')).toBeInTheDocument()
    const sessionsLink = screen.getByRole('link', { name: 'Sessions' })
    expect(sessionsLink).toBeInTheDocument()
    expect(sessionsLink).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('button', { name: 'Go to Dashboard' })).not.toBeInTheDocument()
  })

  it('hides Header and renders FloatingDashboardButton on /session/[sessionId]', () => {
    mockUsePathname.mockReturnValue('/session/session-123')

    render(
      <>
        <Header />
        <FloatingDashboardButton />
      </>
    )

    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to Dashboard' })).toBeInTheDocument()
  })

  it('hides Header and renders FloatingDashboardButton on /chat and /chat/[agentId]', () => {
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
})

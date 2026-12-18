import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import AgentsPage from '../page'
import { useAuthStore } from '@/lib/store/auth'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('@/lib/api/services', () => ({
  listAgents: vi.fn().mockResolvedValue({
    items: [
      {
        id: 'social-1',
        name: 'Social Media Manager Agent',
        description: 'Plans and publishes content',
        createdTime: new Date().toISOString(),
        updatedTime: new Date().toISOString(),
      },
      {
        id: 'story-agent',
        name: 'Story Agent',
        description: 'Writes a complete short story',
        createdTime: new Date().toISOString(),
        updatedTime: new Date().toISOString(),
      },
      {
        id: 'story-phase-1',
        name: 'Story Phase 1',
        description: 'Outline step',
        createdTime: new Date().toISOString(),
        updatedTime: new Date().toISOString(),
      },
      {
        id: 'intent-classifier',
        name: 'Intent Classifier',
        description: 'Routes incoming requests',
        createdTime: new Date().toISOString(),
        updatedTime: new Date().toISOString(),
      },
    ],
  }),
  deleteAgent: vi.fn(),
}))

vi.mock('framer-motion', () => {
  const MOTION_PROPS = new Set([
    'whileHover',
    'whileTap',
    'initial',
    'animate',
    'exit',
    'transition',
    'layout',
  ])

  const cache = new Map<string, React.ComponentType<Record<string, unknown>>>()
  const getMotionComponent = (tag: string) => {
    if (!cache.has(tag)) {
      const MotionComponent = React.forwardRef<HTMLElement, Record<string, unknown>>(
        ({ children, ...rest }, ref) => {
          const domProps = Object.fromEntries(
            Object.entries(rest).filter(([key]) => !MOTION_PROPS.has(key))
          )
          return React.createElement(tag, { ...domProps, ref }, children as React.ReactNode)
        }
      )
      MotionComponent.displayName = `motion.${tag}`
      cache.set(tag, MotionComponent)
    }
    return cache.get(tag)!
  }

  return {
    motion: new Proxy(
      {},
      {
        get: (_target, prop: string) => getMotionComponent(prop),
      }
    ),
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useInView: () => true,
  }
})

describe('AgentsPage (/agents)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      isAuthenticated: true,
      isChecking: false,
      user: { id: 'u1', displayName: 'Megh Thakkar' },
      roleIds: ['user'],
    })
  })

  it('shows all agents including internal/step agents on the Agents management page', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <AgentsPage />
      </QueryClientProvider>
    )

    expect(await screen.findByText('Social Media Manager Agent')).toBeInTheDocument()
    expect(screen.getByText('Story Agent')).toBeInTheDocument()
    expect(screen.getByText('Story Phase 1')).toBeInTheDocument()
    expect(screen.getByText('Intent Classifier')).toBeInTheDocument()
    expect(screen.getByText('4 of 4 agents')).toBeInTheDocument()
  })
})

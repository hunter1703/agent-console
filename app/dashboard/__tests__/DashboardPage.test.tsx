import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import DashboardPage from '../page'
import { useAuthStore } from '@/lib/store/auth'
import { useInterruptStore } from '@/lib/stores/interruptStore'

const mockPush = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

const {
  mockListSessions,
  mockListConnections,
} = vi.hoisted(() => ({
  mockListSessions: vi.fn().mockResolvedValue({
    items: [
      {
        id: 'sess-today',
        name: 'Draft Instagram launch',
        status: 'COMPLETED',
        messageCount: 4,
        createdTime: new Date().toISOString(),
        updatedTime: new Date().toISOString(),
      },
    ],
  }),
  mockListConnections: vi.fn().mockResolvedValue({ items: [] }),
}))

vi.mock('@/lib/api/connections', () => ({
  listConnections: mockListConnections,
}))

vi.mock('@/lib/api/services', () => ({
  listAgents: vi.fn().mockResolvedValue({
    items: [
      {
        id: 'social-1',
        agentId: 'social-1',
        name: 'Social Writer',
        description: 'Writes Instagram captions and weekly campaigns',
        metadata: { featured: true },
        createdTime: new Date().toISOString(),
        updatedTime: new Date().toISOString(),
      },
      {
        id: 'story-agent',
        agentId: 'story-agent',
        name: 'Story Agent',
        description: 'Writes interactive stories',
        createdTime: new Date().toISOString(),
        updatedTime: new Date().toISOString(),
      },
      {
        id: 'story-phase-1',
        agentId: 'story-phase-1',
        name: 'Story Phase 1',
        description: 'First story step',
        createdTime: new Date().toISOString(),
        updatedTime: new Date().toISOString(),
      },
      {
        id: 'intent-classifier',
        agentId: 'intent-classifier',
        name: 'Intent Classifier',
        description: 'Routes incoming chats',
        createdTime: new Date().toISOString(),
        updatedTime: new Date().toISOString(),
      },
      {
        id: 'test-eval',
        agentId: 'test-eval',
        name: 'Internal Test Agent',
        description: 'Debug eval agent',
        createdTime: new Date().toISOString(),
        updatedTime: new Date().toISOString(),
      },
    ],
  }),
  listSessions: mockListSessions,
}))

const { mockIsLiveMemoryApiEnabled, mockListMemories } = vi.hoisted(() => ({
  mockIsLiveMemoryApiEnabled: vi.fn(() => false),
  mockListMemories: vi.fn().mockResolvedValue([
    { id: 'm1', subject: 'Your Business', fact: 'Sunrise Bakery', source: 'Chat', createdAt: new Date().toISOString() },
  ]),
}))

vi.mock('@/lib/api/memory', () => ({
  ENABLE_MEMORY_PANEL: true,
  isLiveMemoryApiEnabled: mockIsLiveMemoryApiEnabled,
  listMemories: mockListMemories,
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
  }
})

describe('DashboardPage (Home)', () => {
  beforeEach(() => {
    mockPush.mockReset()
    mockIsLiveMemoryApiEnabled.mockReturnValue(false)
    mockListMemories.mockClear()
    mockListConnections.mockResolvedValue({ items: [] })
    mockListSessions.mockResolvedValue({
      items: [
        {
          id: 'sess-today',
          name: 'Draft Instagram launch',
          status: 'COMPLETED',
          messageCount: 4,
          createdTime: new Date().toISOString(),
          updatedTime: new Date().toISOString(),
        },
      ],
    })
    useInterruptStore.getState().clearInterrupts()
    useAuthStore.setState({
      isAuthenticated: true,
      isChecking: false,
      user: { id: 'u1', displayName: 'Megh Thakkar' },
      roleIds: ['user'],
    })
  })

  it('greets signed-in user by first name even when displayName is empty and only email/username is set', () => {
    useAuthStore.setState({
      isAuthenticated: true,
      isChecking: false,
      user: { id: 'u2', displayName: '', email: 'megh.thakkar@example.com' },
      roleIds: ['user'],
    })

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <DashboardPage />
      </QueryClientProvider>
    )

    expect(screen.getByText(/Good (morning|afternoon|evening), Megh/)).toBeInTheDocument()
  })

  it('hides Things learned on Home while memory is a sample preview', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <DashboardPage />
      </QueryClientProvider>
    )

    expect(screen.getByText(/Good (morning|afternoon|evening), Megh/)).toBeInTheDocument()
    expect(screen.getByText('Chats handled today')).toBeInTheDocument()
    expect(screen.getByText('Tasks done')).toBeInTheDocument()
    expect(screen.getByText('Approvals waiting')).toBeInTheDocument()
    expect(screen.queryByText('Things learned')).not.toBeInTheDocument()
    expect(mockListMemories).not.toHaveBeenCalled()

    expect(await screen.findByText('Social Writer')).toBeInTheDocument()
    expect(screen.getByText('Story')).toBeInTheDocument()
    expect(screen.getByText('SW')).toBeInTheDocument()
    expect(screen.getByText('ST')).toBeInTheDocument()
    const grid = screen.getByTestId('assistants-grid')
    expect(within(grid).getAllByTestId('agent-card')).toHaveLength(2)
    expect(within(grid).getByText('Customer & Social')).toBeInTheDocument()
    expect(within(grid).getByText('Writing & Creative')).toBeInTheDocument()
    const topPickBadge = screen.getByText('Top pick')
    expect(topPickBadge).toBeInTheDocument()
    expect(topPickBadge).toHaveClass('text-amber-950', 'dark:text-amber-100', 'dark:bg-amber-400/20')
    expect(screen.queryByText('Story Phase 1')).not.toBeInTheDocument()
    expect(screen.queryByText('Intent Classifier')).not.toBeInTheDocument()
    expect(screen.queryByText('Internal Test')).not.toBeInTheDocument()

    // Group filter chips keep single-card groups browsable without forcing sparse desktop rows
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Writing & Creative' }))
    expect(within(screen.getByTestId('assistants-grid')).getAllByTestId('agent-card')).toHaveLength(1)
    expect(screen.queryByText('Social Writer')).not.toBeInTheDocument()
    expect(screen.getByText('Story')).toBeInTheDocument()
  })

  it('shows classifiers and Story Phase steps to admins only', async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      isChecking: false,
      user: { id: 'admin-1', displayName: 'Megh Thakkar' },
      roleIds: ['admin'],
    })

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <DashboardPage />
      </QueryClientProvider>
    )

    expect(await screen.findByText('Story Phase 1')).toBeInTheDocument()
    expect(screen.getByText('Intent Classifier')).toBeInTheDocument()
    expect(screen.getByText('Internal Test')).toBeInTheDocument()
  })

  it('shows Things learned on Home when the live memory API is enabled', async () => {
    mockIsLiveMemoryApiEnabled.mockReturnValue(true)
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <DashboardPage />
      </QueryClientProvider>
    )

    expect(screen.getByText('Things learned')).toBeInTheDocument()
    expect(await screen.findByText('Social Writer')).toBeInTheDocument()
    expect(mockListMemories).toHaveBeenCalledTimes(1)
  })

  it('shows the Get started card instead of zero stat cards when the user has no sessions', async () => {
    mockListSessions.mockResolvedValue({ items: [] })
    mockListConnections.mockResolvedValue({
      items: [{ id: 'conn-1', name: 'Gmail' }],
    })

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <DashboardPage />
      </QueryClientProvider>
    )

    const card = await screen.findByTestId('get-started-card')
    expect(card).toBeInTheDocument()
    expect(screen.queryByText('Chats handled today')).not.toBeInTheDocument()
    expect(within(card).getByText('Connect an app')).toHaveClass('line-through')
    expect(within(card).getByLabelText('Completed')).toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(within(card).getByRole('button', { name: /Have your first chat/i }))
    expect(mockPush).toHaveBeenCalledWith('/chat?agent=social-1')

    await user.click(within(card).getByRole('button', { name: /See what your assistant remembers/i }))
    expect(mockPush).toHaveBeenCalledWith('/memory')
  })
})

import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { InterruptRequestCard } from '../InterruptRequestCard'
import ApprovalsPage from '@/app/approvals/page'
import { useInterruptStore } from '@/lib/stores/interruptStore'

const mockSubmitInterruptResponse = vi.fn().mockResolvedValue(undefined)
const mockPush = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

vi.mock('@/lib/api/interrupts', () => ({
  submitInterruptResponse: (...args: unknown[]) => mockSubmitInterruptResponse(...args),
}))

vi.mock('@/lib/api/services', () => ({
  listSessions: vi.fn().mockResolvedValue({ items: [{ id: 'sess-1', name: 'Instagram Launch' }] }),
  listAgents: vi.fn().mockResolvedValue({ items: [{ id: 'agent-1', name: 'Social Helper' }] }),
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
  }
})

describe('InterruptRequestCard friendly copy and Yes / Edit / No actions', () => {
  beforeEach(() => {
    mockSubmitInterruptResponse.mockClear()
    mockPush.mockClear()
    useInterruptStore.getState().clearInterrupts()
  })

  it('shows friendly header, "Post this on Instagram?", and Yes / Edit / No buttons', async () => {
    const user = userEvent.setup()
    const onEditSubmit = vi.fn()
    const interrupt = {
      id: 'int-1',
      sessionId: 'sess-1',
      type: 'DECISION' as const,
      question: 'Approve tool instagram_post to publish caption',
      status: 'pending' as const,
      createdAt: '2026-12-17T12:00:00Z',
    }
    useInterruptStore.getState().addInterrupt(interrupt)

    render(
      <InterruptRequestCard
        interrupt={interrupt}
        sessionId="sess-1"
        linkedToolName="instagram_post"
        onEditSubmit={onEditSubmit}
      />
    )

    expect(screen.getByText('Needs your okay')).toBeInTheDocument()
    expect(screen.getByText('Post this on Instagram?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Yes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'No' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.type(
      screen.getByLabelText('Edit request details'),
      'Keep it shorter'
    )
    await user.click(screen.getByRole('button', { name: 'Send edit' }))

    expect(mockSubmitInterruptResponse).toHaveBeenCalledWith('sess-1', 'int-1', {
      kind: 'DECISION',
      approved: false,
    })
    expect(onEditSubmit).toHaveBeenCalledWith(interrupt, 'Keep it shorter')
  })
})

describe('ApprovalsPage', () => {
  beforeEach(() => {
    useInterruptStore.getState().clearInterrupts()
  })

  it('lists pending approvals across multiple sessions', async () => {
    useInterruptStore.getState().addInterrupt({
      id: 'int-a',
      sessionId: 'sess-1',
      type: 'DECISION',
      question: 'Publish Instagram post now',
      status: 'pending',
      createdAt: '2026-12-17T12:00:00Z',
    })
    useInterruptStore.getState().addInterrupt({
      id: 'int-b',
      sessionId: 'sess-2',
      type: 'DECISION',
      question: 'Send email via gmail to client',
      status: 'pending',
      createdAt: '2026-12-17T12:05:00Z',
    })

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <ApprovalsPage />
      </QueryClientProvider>
    )

    expect(screen.getByText('2 items are waiting for your okay')).toBeInTheDocument()
    expect(screen.getByText('Post this on Instagram?')).toBeInTheDocument()
    expect(screen.getByText('Send this email?')).toBeInTheDocument()
    expect(await screen.findByText('Instagram Launch')).toBeInTheDocument()
  })
})

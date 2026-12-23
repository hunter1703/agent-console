import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useChatController } from '@/lib/hooks/useChatController'
import { useChatStore } from '@/lib/store/chat'
import { APIError } from '@/lib/api/client'

const { mockUnsendMessage, mockToastError } = vi.hoisted(() => ({
  mockUnsendMessage: vi.fn(),
  mockToastError: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('session=conv-1'),
}))

vi.mock('@/lib/hooks/useSessionStream', () => ({
  useSessionStream: () => ({ markNavigatingToSession: vi.fn() }),
}))

vi.mock('@/lib/store/ui', () => ({
  useToasts: () => ({ error: mockToastError, success: vi.fn() }),
  useUIStore: (selector: (s: { setPageTitle: () => void }) => unknown) =>
    selector({ setPageTitle: vi.fn() }),
}))

vi.mock('@/lib/api/services', () => ({
  getAgent: vi.fn().mockResolvedValue({ id: 'a1', name: 'Social Agent' }),
  getSession: vi.fn().mockResolvedValue({ id: 'conv-1', name: 'Test chat', agentId: 'a1' }),
  listAgents: vi.fn().mockResolvedValue({ items: [] }),
  listSessions: vi.fn().mockResolvedValue({ items: [] }),
  rollbackSession: vi.fn(),
  stopConversation: vi.fn().mockResolvedValue(undefined),
  unsendMessage: mockUnsendMessage,
}))

describe('useChatController queued unsend (S7)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useChatStore.getState().clearAllSessions()
    useChatStore.getState().addSession({
      sessionId: 'conv-1',
      id: 'conv-1',
      name: 'Test chat',
      agentId: 'a1',
      messages: [
        {
          id: 'm-q1',
          messageId: 'm-q1',
          sessionId: 'conv-1',
          role: 'user',
          content: 'Queued message 1',
          createdTime: new Date().toISOString(),
          updatedTime: new Date().toISOString(),
        },
        {
          id: 'm-q2',
          messageId: 'm-q2',
          sessionId: 'conv-1',
          role: 'user',
          content: 'Queued message 2',
          createdTime: new Date().toISOString(),
          updatedTime: new Date().toISOString(),
        },
      ],
      queuedMessageIds: ['m-q1', 'm-q2'],
      isStreaming: true,
      connectionStatus: 'connected',
      lastActivity: new Date().toISOString(),
      messageCount: 2,
      createdTime: new Date().toISOString(),
      updatedTime: new Date().toISOString(),
      toolCalls: {},
      corrections: {},
      activePlan: null,
      timeline: [
        { type: 'message', id: 'm-q1', role: 'user' },
        { type: 'message', id: 'm-q2', role: 'user' },
      ],
    })
    useChatStore.getState().setActiveSession('conv-1')
  })

  it('removes message on 204 unsend and shows "Too late" toast while clearing chip on 409', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )

    const { result } = renderHook(() => useChatController(), { wrapper })

    // 204 success removes m-q1
    mockUnsendMessage.mockResolvedValueOnce(undefined)
    await act(async () => {
      await result.current.handleUnsendMessage('m-q1')
    })

    let session = useChatStore.getState().sessions['conv-1']
    expect(session.messages.some((m) => m.messageId === 'm-q1')).toBe(false)
    expect(session.queuedMessageIds).not.toContain('m-q1')

    // 409 conflict keeps m-q2, clears chip, and shows toast
    mockUnsendMessage.mockRejectedValueOnce(new APIError('Already picked up', 409))
    await act(async () => {
      await result.current.handleUnsendMessage('m-q2')
    })

    session = useChatStore.getState().sessions['conv-1']
    expect(session.messages.some((m) => m.messageId === 'm-q2')).toBe(true)
    expect(session.queuedMessageIds).not.toContain('m-q2')
    expect(mockToastError).toHaveBeenCalledWith('Too late — the assistant has already read it')
  })
})

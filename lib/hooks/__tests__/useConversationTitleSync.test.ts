import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import React from 'react'
import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useConversationTitleSync } from '../useConversationTitleSync'
import { getSession } from '@/lib/api/services'
import { queryKeys } from '@/lib/query/client'
import { useChatStore } from '@/lib/store/chat'

vi.mock('@/lib/api/services', () => ({
  getSession: vi.fn(),
}))

function seedSession(sessionId: string, name: string) {
  const now = '2026-12-24T00:00:00Z'
  useChatStore.getState().addSession({
    id: sessionId,
    sessionId,
    agentId: 'social',
    name,
    messages: [],
    isStreaming: false,
    connectionStatus: 'connected',
    lastActivity: now,
    messageCount: 0,
    createdTime: now,
    updatedTime: now,
    toolCalls: {},
    corrections: {},
    activePlan: null,
    timeline: [],
  })
}

describe('useConversationTitleSync (R5)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(getSession).mockReset()
    useChatStore.getState().clearAllSessions()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('refetches at 3s and 8s, stops as soon as the title changes, updates header state, and invalidates session lists', async () => {
    const sid = 'conv-title-1'
    seedSession(sid, 'Untitled Conversation')

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')

    vi.mocked(getSession)
      .mockResolvedValueOnce({
        id: sid,
        sessionId: sid,
        agentId: 'social',
        name: 'Untitled Conversation',
        createdTime: '2026-12-24T00:00:00Z',
        updatedTime: '2026-12-24T00:00:03Z',
        messageCount: 2,
      })
      .mockResolvedValueOnce({
        id: sid,
        sessionId: sid,
        agentId: 'social',
        name: 'Diwali Sale Post Ideas',
        createdTime: '2026-12-24T00:00:00Z',
        updatedTime: '2026-12-24T00:00:08Z',
        messageCount: 2,
      })

    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: queryClient }, children)

    const { rerender } = renderHook(
      ({ runFinishedCount }: { runFinishedCount: number }) =>
        useConversationTitleSync({
          sessionId: sid,
          currentName: 'Untitled Conversation',
          runFinishedCount,
        }),
      { wrapper, initialProps: { runFinishedCount: 0 } }
    )

    // Before first RUN_FINISHED: nothing scheduled
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000)
    })
    expect(getSession).not.toHaveBeenCalled()

    // First RUN_FINISHED triggers
    rerender({ runFinishedCount: 1 })

    // Before 3s: still 0 calls
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2999)
    })
    expect(getSession).not.toHaveBeenCalled()

    // At 3s: try #1 returns still Untitled Conversation
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(getSession).toHaveBeenCalledTimes(1)
    expect(getSession).toHaveBeenCalledWith(sid)
    expect(invalidateSpy).not.toHaveBeenCalled()

    // At 8s (+5s): try #2 returns the generated title and stops scheduling try #3
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(getSession).toHaveBeenCalledTimes(2)
    expect(useChatStore.getState().sessions[sid].name).toBe('Diwali Sale Post Ideas')
    expect(queryClient.getQueryData<{ name: string }>(queryKeys.sessions.detail(sid))?.name).toBe(
      'Diwali Sale Post Ideas'
    )
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.sessions.lists() })

    // At 15s and beyond: no 3rd try because the name already changed
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000)
    })
    expect(getSession).toHaveBeenCalledTimes(2)
  })

  it('stops after at most 3 tries (3s, 8s, 15s) even if the title stays untitled', async () => {
    const sid = 'conv-title-max'
    seedSession(sid, '')

    vi.mocked(getSession).mockResolvedValue({
      id: sid,
      sessionId: sid,
      agentId: 'social',
      name: 'Untitled Conversation',
      createdTime: '2026-12-24T00:00:00Z',
      updatedTime: '2026-12-24T00:00:00Z',
      messageCount: 2,
    })

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: queryClient }, children)

    renderHook(
      () =>
        useConversationTitleSync({
          sessionId: sid,
          currentName: '',
          runFinishedCount: 1,
        }),
      { wrapper }
    )

    // 3s
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(getSession).toHaveBeenCalledTimes(1)

    // 8s
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(getSession).toHaveBeenCalledTimes(2)

    // 15s
    await act(async () => {
      await vi.advanceTimersByTimeAsync(7000)
    })
    expect(getSession).toHaveBeenCalledTimes(3)

    // Never polls again
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000)
    })
    expect(getSession).toHaveBeenCalledTimes(3)
  })

  it('cancels pending timers when the user leaves the chat', async () => {
    const sid = 'conv-title-leave'
    seedSession(sid, 'Untitled Conversation')

    vi.mocked(getSession).mockResolvedValue({
      id: sid,
      sessionId: sid,
      agentId: 'social',
      name: 'Updated Name',
      createdTime: '2026-12-24T00:00:00Z',
      updatedTime: '2026-12-24T00:00:00Z',
      messageCount: 2,
    })

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: queryClient }, children)

    const { unmount } = renderHook(
      () =>
        useConversationTitleSync({
          sessionId: sid,
          currentName: 'Untitled Conversation',
          runFinishedCount: 1,
        }),
      { wrapper }
    )

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500)
    })
    unmount()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000)
    })
    expect(getSession).not.toHaveBeenCalled()
  })
})

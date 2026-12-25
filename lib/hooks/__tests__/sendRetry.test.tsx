import '@testing-library/jest-dom/vitest'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, renderHook, screen, act, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React, { createRef } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useChatController, isRetryableInvokeError } from '@/lib/hooks/useChatController'
import { useChatStore } from '@/lib/store/chat'
import { APIError } from '@/lib/api/client'
import { ChatTimeline } from '@/components/chat/ChatTimeline'
import { invokeAgentStream } from '@/lib/api/services'
import '@/lib/sse/handler'
import '@/lib/sse/streaming'

const { mockToastError } = vi.hoisted(() => ({
  mockToastError: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('session=conv-retry'),
}))

vi.mock('@/lib/hooks/useSessionStream', () => ({
  useSessionStream: () => ({ markNavigatingToSession: vi.fn() }),
}))

vi.mock('@/lib/store/ui', () => ({
  useToasts: () => ({ error: mockToastError, success: vi.fn() }),
  useUIStore: (selector: (s: { setPageTitle: () => void }) => unknown) =>
    selector({ setPageTitle: vi.fn() }),
}))

vi.mock('@/components/chat/VirtualTimelineList', () => ({
  VirtualTimelineList: ({
    itemCount,
    renderItem,
  }: {
    itemCount: number
    renderItem: (idx: number) => React.ReactNode
  }) => (
    <div>
      {Array.from({ length: itemCount }, (_, i) => (
        <React.Fragment key={i}>{renderItem(i)}</React.Fragment>
      ))}
    </div>
  ),
}))

vi.mock('@/lib/api/services', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/services')>('@/lib/api/services')
  return {
    ...actual,
    getAgent: vi.fn().mockResolvedValue({ id: 'a1', name: 'Helper Agent' }),
    getSession: vi.fn().mockResolvedValue({ id: 'conv-retry', name: 'Test', agentId: 'a1' }),
    listAgents: vi.fn().mockResolvedValue({ items: [] }),
    listSessions: vi.fn().mockResolvedValue({ items: [] }),
  }
})

function seedSession() {
  useChatStore.getState().clearAllSessions()
  useChatStore.getState().addSession({
    sessionId: 'conv-retry',
    id: 'conv-retry',
    name: 'Test',
    agentId: 'a1',
    messages: [],
    isStreaming: false,
    connectionStatus: 'connected',
    lastActivity: new Date().toISOString(),
    messageCount: 0,
    createdTime: new Date().toISOString(),
    updatedTime: new Date().toISOString(),
    toolCalls: {},
    corrections: {},
    activePlan: null,
    timeline: [],
  })
  useChatStore.getState().setActiveSession('conv-retry')
}

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children)
  }
}

function makeSseResponse(events: Array<Record<string, unknown>>, messageId = 'msg-real-1') {
  const encoder = new TextEncoder()
  const payload = events.map((ev) => `data: ${JSON.stringify(ev)}\n\n`).join('')
  const stream = new ReadableStream({
    start(controller) {
      if (payload) controller.enqueue(encoder.encode(payload))
      controller.close()
    },
  })
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'X-Message-Id': messageId,
    },
  })
}

describe('Message send retry & no fake assistant errors (T2)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    seedSession()
    vi.useFakeTimers()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    useChatStore.getState().clearAllSessions()
  })

  it('classifies 5xx / network errors as retryable and 400/401/403/404/409 as non-retryable', () => {
    expect(isRetryableInvokeError(new APIError('Down', 500))).toBe(true)
    expect(isRetryableInvokeError(new APIError('Gateway', 502))).toBe(true)
    expect(isRetryableInvokeError(new APIError('Busy', 503))).toBe(true)
    expect(isRetryableInvokeError(new APIError('Timeout', 504))).toBe(true)
    expect(isRetryableInvokeError(new TypeError('Failed to fetch'))).toBe(true)

    expect(isRetryableInvokeError(new APIError('Bad', 400))).toBe(false)
    expect(isRetryableInvokeError(new APIError('Unauth', 401))).toBe(false)
    expect(isRetryableInvokeError(new APIError('Forbidden', 403))).toBe(false)
    expect(isRetryableInvokeError(new APIError('Missing', 404))).toBe(false)
    expect(isRetryableInvokeError(new APIError('Conflict', 409))).toBe(false)
  })

  it('retries a 503 once with the exact same messageId, shows Sending…, then delivers the answer cleanly', async () => {
    const sentMessageIds: string[] = []
    let calls = 0

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
        calls += 1
        const body = JSON.parse(String(init?.body || '{}')) as {
          messages?: Array<{ id: string }>
        }
        if (body.messages?.[0]?.id) sentMessageIds.push(body.messages[0].id)

        if (calls === 1) {
          return Promise.resolve(new Response('Busy', { status: 503 }))
        }
        return Promise.resolve(
          makeSseResponse(
            [
              { type: 'RUN_STARTED', runId: 'run-1', threadId: 'conv-retry' },
              { type: 'TEXT_MESSAGE_START', messageId: 'a-1', role: 'assistant', runId: 'run-1' },
              { type: 'TEXT_MESSAGE_CHUNK', messageId: 'a-1', delta: 'Order confirmed!' },
              { type: 'TEXT_MESSAGE_END', messageId: 'a-1' },
              { type: 'RUN_FINISHED', runId: 'run-1' },
            ],
            body.messages?.[0]?.id || 'u-1'
          )
        )
      })
    )

    const { result, unmount } = renderHook(() => useChatController(), { wrapper: makeWrapper() })

    let sendPromise!: Promise<void>
    await act(async () => {
      sendPromise = result.current.handleSendMessage('Send my order')
      for (
        let i = 0;
        i < 20 && useChatStore.getState().sessions['conv-retry']?.messages[0]?.metadata?.deliveryStatus !== 'sending';
        i++
      ) {
        await vi.advanceTimersByTimeAsync(20)
      }
    })

    let session = useChatStore.getState().sessions['conv-retry']
    expect(session.messages).toHaveLength(1)
    expect(session.messages[0].metadata?.deliveryStatus).toBe('sending')

    // Advance past 1s delay so second attempt runs and succeeds
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
      await sendPromise
    })

    expect(calls).toBe(2)
    expect(sentMessageIds).toHaveLength(2)
    expect(sentMessageIds[0]).toBe(sentMessageIds[1])

    session = useChatStore.getState().sessions['conv-retry']
    const userMessages = session.messages.filter((m) => m.role === 'user')
    const assistantMessages = session.messages.filter((m) => m.role === 'assistant')
    expect(userMessages).toHaveLength(1)
    expect(userMessages[0].metadata?.deliveryStatus).toBeUndefined()
    expect(assistantMessages).toHaveLength(1)
    expect(assistantMessages[0].content).toBe('Order confirmed!')
    unmount()
  })

  it('marks Not sent after 3 failed retries (1s, 3s, 7s) with no fake assistant message, and Retry reuses the same messageId', async () => {
    const sentMessageIds: string[] = []
    let calls = 0

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
        calls += 1
        const body = JSON.parse(String(init?.body || '{}')) as {
          messages?: Array<{ id: string }>
        }
        if (body.messages?.[0]?.id) sentMessageIds.push(body.messages[0].id)

        // First 4 calls fail (initial + 3 retries); 5th call (manual Retry) succeeds
        if (calls <= 4) {
          return Promise.resolve(new Response('Server error', { status: 500 }))
        }
        return Promise.resolve(
          makeSseResponse(
            [
              { type: 'RUN_STARTED', runId: 'run-retry', threadId: 'conv-retry' },
              { type: 'TEXT_MESSAGE_START', messageId: 'a-retry', role: 'assistant', runId: 'run-retry' },
              { type: 'TEXT_MESSAGE_CHUNK', messageId: 'a-retry', delta: 'Recovered!' },
              { type: 'TEXT_MESSAGE_END', messageId: 'a-retry' },
              { type: 'RUN_FINISHED', runId: 'run-retry' },
            ],
            body.messages?.[0]?.id || 'u-1'
          )
        )
      })
    )

    const { result, unmount } = renderHook(() => useChatController(), { wrapper: makeWrapper() })

    let sendPromise!: Promise<void>
    await act(async () => {
      sendPromise = result.current.handleSendMessage('Important note')
      await vi.advanceTimersByTimeAsync(1100)
      await vi.advanceTimersByTimeAsync(3100)
      await vi.advanceTimersByTimeAsync(7100)
      await sendPromise
    })

    expect(calls).toBe(4)
    expect(new Set(sentMessageIds).size).toBe(1)

    let session = useChatStore.getState().sessions['conv-retry']
    expect(session.messages).toHaveLength(1) // No fake assistant message!
    expect(session.messages[0].role).toBe('user')
    expect(session.messages[0].metadata?.deliveryStatus).toBe('failed')

    // Verify manual Retry via ChatTimeline / handleRetryUserMessage reuses exact same id
    const userMsgId = session.messages[0].messageId
    await act(async () => {
      await result.current.handleRetryUserMessage(userMsgId)
    })

    expect(calls).toBe(5)
    expect(new Set(sentMessageIds).size).toBe(1)

    session = useChatStore.getState().sessions['conv-retry']
    expect(session.messages.filter((m) => m.role === 'user')).toHaveLength(1)
    expect(session.messages[0].metadata?.deliveryStatus).toBeUndefined()
    expect(session.messages[1].content).toBe('Recovered!')
    unmount()
  })

  it('never retries a 409 response and never adds a fake assistant message', async () => {
    let calls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        calls += 1
        return Promise.resolve(
          new Response(JSON.stringify({ code: '409', message: 'Conflict' }), { status: 409 })
        )
      })
    )

    const { result } = renderHook(() => useChatController(), { wrapper: makeWrapper() })

    await act(async () => {
      await result.current.handleSendMessage('Do not duplicate')
    })

    expect(calls).toBe(1)
    const session = useChatStore.getState().sessions['conv-retry']
    expect(session.messages).toHaveLength(1)
    expect(session.messages[0].role).toBe('user')
    expect(session.messages[0].metadata?.deliveryStatus).toBe('failed')
    expect(mockToastError).toHaveBeenCalled()
  })

  it('throws InvokeIncompleteError when response closes empty before X-Message-Id or events', async () => {
    const emptyBody = new ReadableStream({
      start(controller) {
        controller.close()
      },
    })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(emptyBody, { status: 200 }))
    )

    await expect(
      invokeAgentStream('a1', { text: 'Ping' }, { onSessionId: vi.fn(), onEvent: vi.fn() })
    ).rejects.toThrow(/before X-Message-Id or any event/i)
  })

  it('renders Sending… and Not sent with Retry under user bubble in ChatTimeline without showing FailedReplyCard', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    const onRetryUserMessage = vi.fn()
    const scrollRef = createRef<HTMLDivElement>()

    const sendingMap = new Map([
      [
        'u-1',
        {
          id: 'u-1',
          messageId: 'u-1',
          sessionId: 'conv-1',
          role: 'user' as const,
          content: 'Check stock',
          metadata: { deliveryStatus: 'sending' as const },
          createdTime: '2026-12-25T10:00:00Z',
          updatedTime: '2026-12-25T10:00:00Z',
        },
      ],
    ])

    const { rerender } = render(
      <ChatTimeline
        timeline={[{ type: 'message', id: 'u-1', role: 'user' }]}
        streamingMessages={{}}
        messageById={sendingMap}
        activeToolCalls={{}}
        activePlan={null}
        interruptsMap={new Map()}
        correctionEvents={{}}
        queuedMessageIds={[]}
        isStreaming={false}
        isSending={true}
        connectionStatus="disconnected"
        scrollContainerRef={scrollRef}
        resolveAgentName={() => 'Helper'}
        onUnsendMessage={vi.fn()}
        onRetryUserMessage={onRetryUserMessage}
        onRollbackMessage={vi.fn()}
        onRetryLastMessage={vi.fn()}
        onDismissCorrection={vi.fn()}
      />
    )

    expect(screen.getByTestId('user-message-sending')).toHaveTextContent('Sending…')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    const failedMap = new Map([
      [
        'u-1',
        {
          id: 'u-1',
          messageId: 'u-1',
          sessionId: 'conv-1',
          role: 'user' as const,
          content: 'Check stock',
          metadata: { deliveryStatus: 'failed' as const },
          createdTime: '2026-12-25T10:00:00Z',
          updatedTime: '2026-12-25T10:00:00Z',
        },
      ],
    ])

    rerender(
      <ChatTimeline
        timeline={[{ type: 'message', id: 'u-1', role: 'user' }]}
        streamingMessages={{}}
        messageById={failedMap}
        activeToolCalls={{}}
        activePlan={null}
        interruptsMap={new Map()}
        correctionEvents={{}}
        queuedMessageIds={[]}
        isStreaming={false}
        isSending={false}
        connectionStatus="disconnected"
        scrollContainerRef={scrollRef}
        resolveAgentName={() => 'Helper'}
        onUnsendMessage={vi.fn()}
        onRetryUserMessage={onRetryUserMessage}
        onRollbackMessage={vi.fn()}
        onRetryLastMessage={vi.fn()}
        onDismissCorrection={vi.fn()}
      />
    )

    expect(screen.getByTestId('user-message-failed')).toHaveTextContent('Not sent')
    expect(screen.queryByText("Sorry, I couldn't finish that answer.")).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetryUserMessage).toHaveBeenCalledWith('u-1')
  })
})

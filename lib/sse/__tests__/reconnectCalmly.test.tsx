import '@testing-library/jest-dom/vitest'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, renderHook, screen, act, waitFor } from '@testing-library/react'
import React, { createRef } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useChatController, reconnectToSession } from '@/lib/hooks/useChatController'
import { useChatStore } from '@/lib/store/chat'
import { openManagedSessionStream } from '@/lib/sse/managedStream'
import { resetConversationApiGeneration } from '@/lib/api/conversationPaths'
import { ReconnectingPill } from '@/components/chat/ConnectionStatusBanner'
import { ChatTimeline } from '@/components/chat/ChatTimeline'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('session=conv-t3'),
}))

vi.mock('@/lib/hooks/useSessionStream', () => ({
  useSessionStream: () => ({ markNavigatingToSession: vi.fn() }),
}))

vi.mock('@/lib/store/ui', () => ({
  useToasts: () => ({ error: vi.fn(), success: vi.fn() }),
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
    getSession: vi.fn().mockResolvedValue({ id: 'conv-t3', name: 'Test', agentId: 'a1' }),
    listAgents: vi.fn().mockResolvedValue({ items: [] }),
    listSessions: vi.fn().mockResolvedValue({ items: [] }),
  }
})

function makeSseStream() {
  const encoder = new TextEncoder()
  let ctrl!: ReadableStreamDefaultController<Uint8Array>
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      ctrl = c
    },
  })
  return {
    stream,
    push: (ev: Record<string, unknown>) =>
      ctrl.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`)),
    close: () => {
      try {
        ctrl.close()
      } catch {
        // already closed
      }
    },
  }
}

function seedSession() {
  useChatStore.getState().clearAllSessions()
  useChatStore.getState().addSession({
    sessionId: 'conv-t3',
    id: 'conv-t3',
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
  useChatStore.getState().setActiveSession('conv-t3')
}

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children)
  }
}

describe('Calm reconnection during server restarts (T3)', () => {
  beforeEach(() => {
    resetConversationApiGeneration()
    seedSession()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    useChatStore.getState().clearAllSessions()
  })

  it('shows Reconnecting… pill when invoke stream drops mid-answer, deduplicates replay on reconnect, and hides pill when events resume', async () => {
    const invokeSse = makeSseStream()
    const replaySse = makeSseStream()

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: string | URL) => {
        const url = String(input)
        if (url.includes('/v1/agent/a1/invoke')) {
          return Promise.resolve(
            new Response(invokeSse.stream, {
              status: 200,
              headers: {
                'Content-Type': 'text/event-stream',
                'X-Message-Id': 'u-t3-1',
              },
            })
          )
        }
        if (url.includes('/v1/conversation/conv-t3/stream')) {
          return Promise.resolve(
            new Response(replaySse.stream, {
              status: 200,
              headers: { 'Content-Type': 'text/event-stream' },
            })
          )
        }
        return Promise.resolve(new Response('{}', { status: 404 }))
      })
    )

    const { result, unmount } = renderHook(() => useChatController(), { wrapper: makeWrapper() })

    let sendPromise!: Promise<void>
    act(() => {
      sendPromise = result.current.handleSendMessage('Summarize today sales')
    })

    // Stream emits partial answer and closes abruptly without RUN_FINISHED
    await waitFor(() =>
      expect(useChatStore.getState().sessions['conv-t3']?.messages.length).toBe(1)
    )
    act(() => {
      invokeSse.push({ type: 'RUN_STARTED', runId: 'run-t3', threadId: 'conv-t3' })
      invokeSse.push({
        type: 'TEXT_MESSAGE_START',
        messageId: 'msg-t3-1',
        role: 'assistant',
        runId: 'run-t3',
      })
      invokeSse.push({
        type: 'TEXT_MESSAGE_CHUNK',
        messageId: 'msg-t3-1',
        delta: 'Part 1 ',
      })
      invokeSse.close()
    })

    await act(async () => {
      await sendPromise
    })

    // Pill must be visible while reconnecting, and FailedReplyCard must stay hidden
    await waitFor(() => {
      expect(useChatStore.getState().sessions['conv-t3'].isReconnecting).toBe(true)
    })

    const { rerender } = render(
      <>
        <ReconnectingPill isVisible={Boolean(useChatStore.getState().sessions['conv-t3'].isReconnecting)} />
        <ChatTimeline
          timeline={useChatStore.getState().sessions['conv-t3'].timeline}
          streamingMessages={useChatStore.getState().streamingMessages}
          messageById={new Map()}
          activeToolCalls={{}}
          activePlan={null}
          interruptsMap={new Map()}
          correctionEvents={{}}
          queuedMessageIds={[]}
          isStreaming={useChatStore.getState().sessions['conv-t3'].isStreaming}
          isSending={false}
          isReconnecting={useChatStore.getState().sessions['conv-t3'].isReconnecting}
          connectionStatus={useChatStore.getState().sessions['conv-t3'].connectionStatus}
          scrollContainerRef={createRef()}
          resolveAgentName={() => 'Helper'}
          onUnsendMessage={vi.fn()}
          onRollbackMessage={vi.fn()}
          onRetryLastMessage={vi.fn()}
          onDismissCorrection={vi.fn()}
        />
      </>
    )

    expect(screen.getByTestId('reconnecting-pill')).toHaveTextContent('Reconnecting…')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    // Replayed stream arrives with full text including Part 1 + Part 2
    act(() => {
      replaySse.push({ type: 'RUN_STARTED', runId: 'run-t3', threadId: 'conv-t3' })
      replaySse.push({
        type: 'TEXT_MESSAGE_START',
        messageId: 'msg-t3-1',
        role: 'assistant',
        runId: 'run-t3',
      })
      replaySse.push({
        type: 'TEXT_MESSAGE_CHUNK',
        messageId: 'msg-t3-1',
        delta: 'Part 1 ',
      })
      replaySse.push({
        type: 'TEXT_MESSAGE_CHUNK',
        messageId: 'msg-t3-1',
        delta: 'Part 2!',
      })
      replaySse.push({ type: 'TEXT_MESSAGE_END', messageId: 'msg-t3-1' })
      replaySse.push({ type: 'RUN_FINISHED', runId: 'run-t3' })
      replaySse.close()
    })

    await waitFor(() => {
      const s = useChatStore.getState().sessions['conv-t3']
      expect(s.isReconnecting).toBe(false)
      expect(s.isStreaming).toBe(false)
    })

    rerender(
      <>
        <ReconnectingPill isVisible={Boolean(useChatStore.getState().sessions['conv-t3'].isReconnecting)} />
      </>
    )
    expect(screen.queryByTestId('reconnecting-pill')).not.toBeInTheDocument()

    const assistantMsgs = useChatStore
      .getState()
      .sessions['conv-t3'].messages.filter((m) => m.role === 'assistant')
    expect(assistantMsgs).toHaveLength(1)
    expect(assistantMsgs[0].content).toBe('Part 1 Part 2!')

    useChatStore.getState().sseConnection?.close()
    unmount()
  })

  it('treats a stream ending with zero events as a dropped connection and reconnects calmly', async () => {
    vi.useFakeTimers()
    let streamCalls = 0
    const encoder = new TextEncoder()

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        streamCalls += 1
        if (streamCalls === 1) {
          // Busy server returns 200 and immediately closes with zero events
          const empty = new ReadableStream({
            start(c) {
              c.close()
            },
          })
          return Promise.resolve(
            new Response(empty, {
              status: 200,
              headers: { 'Content-Type': 'text/event-stream' },
            })
          )
        }
        const okStream = new ReadableStream({
          start(c) {
            c.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: 'RUN_STARTED', runId: 'run-z', threadId: 'conv-t3' })}\n\n` +
                  `data: ${JSON.stringify({ type: 'RUN_FINISHED', runId: 'run-z' })}\n\n`
              )
            )
            c.close()
          },
        })
        return Promise.resolve(
          new Response(okStream, {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream' },
          })
        )
      })
    )

    const statuses: Array<{ status: string; isReconnecting?: boolean }> = []
    const events: string[] = []
    const handle = openManagedSessionStream('conv-t3', {
      onEvent: (raw) => events.push(raw),
      onStatusChange: (status, meta) =>
        statuses.push({ status, isReconnecting: meta?.isReconnecting }),
      shouldReconnect: () => false,
    })

    await vi.advanceTimersByTimeAsync(10)
    expect(streamCalls).toBe(1)
    expect(statuses.some((s) => s.status === 'connecting' && s.isReconnecting === true)).toBe(true)
    expect(statuses.some((s) => s.status === 'error')).toBe(false)

    // After 1s backoff, reconnect runs and succeeds
    await vi.advanceTimersByTimeAsync(1100)
    expect(streamCalls).toBe(2)
    expect(events).toHaveLength(2)
    expect(statuses[statuses.length - 1]).toEqual({ status: 'disconnected', isReconnecting: false })

    handle.close()
  })

  it('shows FailedReplyCard only after ~30s of continuous reconnect failures', async () => {
    vi.useFakeTimers()

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        const empty = new ReadableStream({
          start(c) {
            c.close()
          },
        })
        return Promise.resolve(
          new Response(empty, {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream' },
          })
        )
      })
    )

    useChatStore.getState().addMessage('conv-t3', {
      id: 'u-1',
      messageId: 'u-1',
      sessionId: 'conv-t3',
      role: 'user',
      content: 'Hello?',
      createdTime: '2026-12-25T10:00:00Z',
      updatedTime: '2026-12-25T10:00:00Z',
    })
    useChatStore
      .getState()
      .addTimelineItem('conv-t3', { type: 'message', id: 'u-1', role: 'user' })
    useChatStore.getState().startStreamingMessage('a-partial', 'assistant')
    useChatStore.getState().appendToStreamingMessage('a-partial', 'Half answer ')
    useChatStore.getState().addTimelineItem('conv-t3', {
      type: 'message',
      id: 'a-partial',
      role: 'assistant',
    })
    useChatStore.getState().updateSession('conv-t3', { isStreaming: true })

    await reconnectToSession('conv-t3', { initialReconnect: true })

    // At 15s: still reconnecting, no failed card yet
    await vi.advanceTimersByTimeAsync(15000)
    expect(useChatStore.getState().sessions['conv-t3'].isReconnecting).toBe(true)
    expect(useChatStore.getState().sessions['conv-t3'].connectionStatus).not.toBe('error')

    // At 31s: exhausted ~30s reconnect budget -> status becomes 'error', FailedReplyCard renders
    await vi.advanceTimersByTimeAsync(16000)
    const session = useChatStore.getState().sessions['conv-t3']
    expect(session.isReconnecting).toBe(false)
    expect(session.connectionStatus).toBe('error')
    expect(session.isStreaming).toBe(false)

    const messageById = new Map(session.messages.map((m) => [m.messageId || m.id, m]))
    render(
      <ChatTimeline
        timeline={session.timeline}
        streamingMessages={useChatStore.getState().streamingMessages}
        messageById={messageById}
        activeToolCalls={{}}
        activePlan={null}
        interruptsMap={new Map()}
        correctionEvents={{}}
        queuedMessageIds={[]}
        isStreaming={session.isStreaming}
        isSending={false}
        isReconnecting={session.isReconnecting}
        connectionStatus={session.connectionStatus}
        scrollContainerRef={createRef()}
        resolveAgentName={() => 'Helper'}
        onUnsendMessage={vi.fn()}
        onRollbackMessage={vi.fn()}
        onRetryLastMessage={vi.fn()}
        onDismissCorrection={vi.fn()}
      />
    )

    expect(screen.getByRole('alert')).toHaveTextContent("Sorry, I couldn't finish that answer.")

    useChatStore.getState().sseConnection?.close()
  })
})

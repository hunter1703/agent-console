import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import React from 'react'
import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { invokeAgentStream } from '@/lib/api/services'
import { AGUIEventHandler, getAGUIEventHandler } from '../handler'
import { useChatStore } from '@/lib/store/chat'
import { useChatController } from '@/lib/hooks/useChatController'
import { resetConversationApiGeneration } from '@/lib/api/conversationPaths'

const replaceMock = vi.fn()
let searchParamsValue = new URLSearchParams('agent=social')

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: replaceMock,
    back: vi.fn(),
  }),
  useSearchParams: () => searchParamsValue,
}))

vi.mock('@/lib/api/services', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/services')>('@/lib/api/services')
  return {
    ...actual,
    getAgent: vi.fn().mockResolvedValue({
      id: 'social',
      name: 'Social Media Manager',
      description: 'Helps manage posts',
      createdTime: '2026-12-24T00:00:00Z',
      updatedTime: '2026-12-24T00:00:00Z',
    }),
    listAgents: vi.fn().mockResolvedValue({
      items: [
        {
          id: 'social',
          name: 'Social Media Manager',
          description: 'Helps manage posts',
          createdTime: '2026-12-24T00:00:00Z',
          updatedTime: '2026-12-24T00:00:00Z',
        },
      ],
      totalCount: 1,
      pageSize: 50,
      pageNumber: 0,
      hasMore: false,
    }),
    listSessions: vi.fn().mockResolvedValue({
      items: [],
      totalCount: 0,
      pageSize: 50,
      pageNumber: 0,
      hasMore: false,
    }),
    getSession: vi.fn().mockResolvedValue(null),
  }
})

const encoder = new TextEncoder()

function sseEvent(payload: Record<string, unknown>): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify({ timestamp: Date.now(), ...payload })}\n\n`)
}

function makeControlledSseStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  let cancelled = false
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
    },
    cancel() {
      cancelled = true
    },
  })
  return {
    stream,
    push: (payload: Record<string, unknown>) => controller.enqueue(sseEvent(payload)),
    close: () => controller.close(),
    isCancelled: () => cancelled,
  }
}

describe('Single live stream per conversation (R4)', () => {
  beforeEach(() => {
    useChatStore.getState().clearAllSessions()
    resetConversationApiGeneration()
    searchParamsValue = new URLSearchParams('agent=social')
    replaceMock.mockReset()
  })

  afterEach(() => {
    const conn = useChatStore.getState().sseConnection
    if (conn) {
      conn.close()
      useChatStore.getState().setSSEConnection(null)
    }
    vi.restoreAllMocks()
  })

  it('queued follow-up only reads X-Message-Id, cancels its response body, and never applies its own invoke events', async () => {
    const invokeStream = makeControlledSseStream()
    invokeStream.push({
      type: 'RUN_STARTED',
      runId: 'run-rogue',
      threadId: 'conv-1',
      rawEvent: { author: 'social' },
    })
    invokeStream.push({
      type: 'TEXT_MESSAGE_START',
      messageId: 'msg-rogue',
      role: 'assistant',
      runId: 'run-rogue',
      rawEvent: { author: 'social' },
    })
    invokeStream.push({
      type: 'TEXT_MESSAGE_CHUNK',
      messageId: 'msg-rogue',
      delta: 'Should never be read from second invoke stream',
      rawEvent: { author: 'social' },
    })
    invokeStream.push({ type: 'TEXT_MESSAGE_END', messageId: 'msg-rogue', rawEvent: { author: 'social' } })

    const cancelSpy = vi.spyOn(invokeStream.stream, 'cancel')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(invokeStream.stream, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream',
            'X-Message-Id': 'msg-queued-real',
          },
        })
      )
    )

    const onMessageId = vi.fn()
    const onSessionId = vi.fn()
    const onEvent = vi.fn()

    await invokeAgentStream(
      'social',
      { threadId: 'conv-1', text: 'Follow up question' },
      { onMessageId, onSessionId, onEvent, headerOnly: true }
    )

    expect(onMessageId).toHaveBeenCalledWith('msg-queued-real')
    expect(onEvent).not.toHaveBeenCalled()
    expect(onSessionId).not.toHaveBeenCalled()
    expect(cancelSpy).toHaveBeenCalledTimes(1)
  })

  it('opens managed conversation stream after the first stream closes with a queued message, delivering the queued answer once', async () => {
    const primaryStream = makeControlledSseStream()
    const queuedInvokeStream = makeControlledSseStream()
    const conversationStream = makeControlledSseStream()

    const queuedInvokeCancelSpy = vi.spyOn(queuedInvokeStream.stream, 'cancel')
    let invokeCount = 0
    const fetchUrls: string[] = []

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: string | URL) => {
        const url = String(input)
        fetchUrls.push(url)

        if (url.includes('/v1/agent/social/invoke')) {
          invokeCount += 1
          if (invokeCount === 1) {
            return Promise.resolve(
              new Response(primaryStream.stream, {
                status: 200,
                headers: {
                  'Content-Type': 'text/event-stream',
                  'X-Message-Id': 'u-msg-1',
                },
              })
            )
          }
          // Second invoke happens while Run 1 is streaming; push events on its body that must be ignored
          queuedInvokeStream.push({
            type: 'TEXT_MESSAGE_START',
            messageId: 'a-msg-dup',
            role: 'assistant',
            runId: 'run-2',
          })
          queuedInvokeStream.push({
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: 'a-msg-dup',
            delta: 'DUPLICATE_FROM_SECOND_INVOKE',
          })
          return Promise.resolve(
            new Response(queuedInvokeStream.stream, {
              status: 200,
              headers: {
                'Content-Type': 'text/event-stream',
                'X-Message-Id': 'u-msg-2',
              },
            })
          )
        }

        if (url.includes('/v1/conversation/conv-single/stream')) {
          return Promise.resolve(
            new Response(conversationStream.stream, {
              status: 200,
              headers: { 'Content-Type': 'text/event-stream' },
            })
          )
        }

        return Promise.resolve(new Response('{}', { status: 404 }))
      })
    )

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: queryClient }, children)

    const { result, unmount } = renderHook(() => useChatController(), { wrapper })

    // 1. Start first turn (do not close primary stream yet)
    let firstSendPromise!: Promise<void>
    act(() => {
      firstSendPromise = result.current.handleSendMessage('First question')
    })

    // Emit Run 1 events on primary stream so session transitions to conv-single and isStreaming = true
    await waitFor(() => expect(invokeCount).toBe(1))
    act(() => {
      primaryStream.push({
        type: 'RUN_STARTED',
        runId: 'run-1',
        threadId: 'conv-single',
        rawEvent: { author: 'social' },
      })
      primaryStream.push({
        type: 'TEXT_MESSAGE_START',
        messageId: 'u-msg-1-1',
        role: 'user',
        runId: 'run-1',
      })
      primaryStream.push({
        type: 'TEXT_MESSAGE_END',
        messageId: 'u-msg-1-1',
        content: 'First question',
        runId: 'run-1',
      })
      primaryStream.push({
        type: 'TEXT_MESSAGE_START',
        messageId: 'msg-11111111-aaaa1111-1',
        role: 'assistant',
        runId: 'run-1',
        rawEvent: { author: 'social' },
      })
      primaryStream.push({
        type: 'TEXT_MESSAGE_CHUNK',
        messageId: 'msg-11111111-aaaa1111-1',
        delta: 'First answer',
        rawEvent: { author: 'social' },
      })
    })

    await waitFor(() => {
      const s = useChatStore.getState().sessions['conv-single']
      expect(s?.isStreaming).toBe(true)
    })

    // 2. Send queued follow-up while Run 1 is streaming -> body must be cancelled, no conversation stream yet
    await act(async () => {
      await result.current.handleSendMessage('Second queued question')
    })

    expect(invokeCount).toBe(2)
    expect(queuedInvokeCancelSpy).toHaveBeenCalledTimes(1)
    expect(useChatStore.getState().sessions['conv-single'].queuedMessageIds).toEqual(['u-msg-2'])
    expect(fetchUrls.some((u) => u.includes('/stream'))).toBe(false)

    // 3. Finish Run 1 and close the primary stream while u-msg-2 is still queued
    await act(async () => {
      primaryStream.push({
        type: 'TEXT_MESSAGE_END',
        messageId: 'msg-11111111-aaaa1111-1',
        rawEvent: { author: 'social' },
      })
      primaryStream.push({
        type: 'RUN_FINISHED',
        runId: 'run-1',
        rawEvent: { author: 'social' },
      })
      primaryStream.close()
      await firstSendPromise
    })

    // Conversation stream must open immediately (NOT liveOnly=true)
    await waitFor(() => {
      const streamUrl = fetchUrls.find((u) => u.includes('/v1/conversation/conv-single/stream'))
      expect(streamUrl).toBeDefined()
      expect(streamUrl).not.toContain('liveOnly=true')
    })

    // 4. Managed stream delivers Run 1 replay + Run 2 queued answer cleanly
    act(() => {
      conversationStream.push({
        type: 'RUN_STARTED',
        runId: 'run-1',
        threadId: 'conv-single',
        rawEvent: { author: 'social' },
      })
      conversationStream.push({
        type: 'TEXT_MESSAGE_START',
        messageId: 'msg-11111111-aaaa1111-2',
        role: 'assistant',
        runId: 'run-1',
        rawEvent: { author: 'social' },
      })
      conversationStream.push({
        type: 'TEXT_MESSAGE_CHUNK',
        messageId: 'msg-11111111-aaaa1111-2',
        delta: 'First answer',
        rawEvent: { author: 'social' },
      })
      conversationStream.push({
        type: 'TEXT_MESSAGE_END',
        messageId: 'msg-11111111-aaaa1111-2',
        rawEvent: { author: 'social' },
      })
      conversationStream.push({
        type: 'RUN_FINISHED',
        runId: 'run-1',
        rawEvent: { author: 'social' },
      })

      conversationStream.push({
        type: 'RUN_STARTED',
        runId: 'run-2',
        threadId: 'conv-single',
        rawEvent: { author: 'social' },
      })
      conversationStream.push({
        type: 'TEXT_MESSAGE_START',
        messageId: 'u-msg-2',
        role: 'user',
        runId: 'run-2',
      })
      conversationStream.push({
        type: 'TEXT_MESSAGE_END',
        messageId: 'u-msg-2',
        content: 'Second queued question',
        runId: 'run-2',
      })
      conversationStream.push({
        type: 'TEXT_MESSAGE_START',
        messageId: 'msg-22222222-bbbb2222-1',
        role: 'assistant',
        runId: 'run-2',
        rawEvent: { author: 'social' },
      })
      conversationStream.push({
        type: 'TEXT_MESSAGE_CHUNK',
        messageId: 'msg-22222222-bbbb2222-1',
        delta: 'Queued ',
        rawEvent: { author: 'social' },
      })
      conversationStream.push({
        type: 'TEXT_MESSAGE_CHUNK',
        messageId: 'msg-22222222-bbbb2222-1',
        delta: 'answer ready',
        rawEvent: { author: 'social' },
      })
      conversationStream.push({
        type: 'TEXT_MESSAGE_END',
        messageId: 'msg-22222222-bbbb2222-1',
        rawEvent: { author: 'social' },
      })
      conversationStream.push({
        type: 'RUN_FINISHED',
        runId: 'run-2',
        rawEvent: { author: 'social' },
      })
    })

    await waitFor(() => {
      const s = useChatStore.getState().sessions['conv-single']
      const assistants = s.messages.filter((m) => m.role === 'assistant')
      expect(assistants).toHaveLength(2)
      expect(assistants.map((m) => m.content)).toEqual(['First answer', 'Queued answer ready'])
      expect(s.queuedMessageIds).toEqual([])
      expect(s.isStreaming).toBe(false)
    })

    getAGUIEventHandler().resetSessionIndex('conv-single')
    unmount()
  })

  it('produces a single correctly ordered message when the same run is fed through two interleaved sources', () => {
    const handler = new AGUIEventHandler()
    const sid = 'conv-interleave'
    const author = { author: 'social' }

    const sendFrom = (sourceId: string, event: Record<string, unknown>) => {
      handler.handleEvent(JSON.stringify({ timestamp: Date.now(), ...event }), sid, sourceId)
    }

    sendFrom('source-a', { type: 'RUN_STARTED', runId: 'run-i', threadId: sid, rawEvent: author })
    sendFrom('source-b', { type: 'RUN_STARTED', runId: 'run-i', threadId: sid, rawEvent: author })

    sendFrom('source-a', {
      type: 'TEXT_MESSAGE_START',
      messageId: 'msg-33333333-abcdef12-1',
      role: 'assistant',
      runId: 'run-i',
      rawEvent: author,
    })
    sendFrom('source-a', {
      type: 'TEXT_MESSAGE_CHUNK',
      messageId: 'msg-33333333-abcdef12-1',
      delta: 'Hello ',
      rawEvent: author,
    })
    // Interleaved second source starts and streams before source-a ends
    sendFrom('source-b', {
      type: 'TEXT_MESSAGE_START',
      messageId: 'msg-33333333-abcdef12-2',
      role: 'assistant',
      runId: 'run-i',
      rawEvent: author,
    })
    sendFrom('source-b', {
      type: 'TEXT_MESSAGE_CHUNK',
      messageId: 'msg-33333333-abcdef12-2',
      delta: 'Hello ',
      rawEvent: author,
    })

    sendFrom('source-a', {
      type: 'TEXT_MESSAGE_CHUNK',
      messageId: 'msg-33333333-abcdef12-1',
      delta: 'shop owner!',
      rawEvent: author,
    })
    expect(
      useChatStore.getState().streamingMessages['msg-33333333-abcdef12']?.content
    ).toBe('Hello shop owner!')

    sendFrom('source-b', {
      type: 'TEXT_MESSAGE_CHUNK',
      messageId: 'msg-33333333-abcdef12-2',
      delta: 'shop owner!',
      rawEvent: author,
    })

    sendFrom('source-a', {
      type: 'TEXT_MESSAGE_END',
      messageId: 'msg-33333333-abcdef12-1',
      rawEvent: author,
    })
    sendFrom('source-b', {
      type: 'TEXT_MESSAGE_END',
      messageId: 'msg-33333333-abcdef12-2',
      rawEvent: author,
    })
    sendFrom('source-a', { type: 'RUN_FINISHED', runId: 'run-i', rawEvent: author })
    sendFrom('source-b', { type: 'RUN_FINISHED', runId: 'run-i', rawEvent: author })

    const session = useChatStore.getState().sessions[sid]
    const assistantMessages = session.messages.filter((m) => m.role === 'assistant')
    expect(assistantMessages).toHaveLength(1)
    expect(assistantMessages[0].content).toBe('Hello shop owner!')
  })
})

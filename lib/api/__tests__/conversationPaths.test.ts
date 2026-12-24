import { describe, it, expect, beforeEach, vi } from 'vitest'
import { APIError, apiClient } from '../client'
import { resumeInterrupt } from '../interrupts'
import { getSession, listSessions, stopConversation } from '../services'
import { openManagedSessionStream } from '@/lib/sse/managedStream'
import {
  conversationDeletePath,
  conversationResumePath,
  conversationRollbackPath,
  conversationStopPath,
  conversationStreamPath,
  conversationUnsendPath,
  fetchWithConversationFallback,
  getConversationApiGeneration,
  getConversationAssetType,
  isConversationStopSupported,
  markConversationStopUnsupported,
  resetConversationApiGeneration,
  withConversationFallback,
} from '../conversationPaths'

describe('conversationPaths (S1)', () => {
  beforeEach(() => {
    resetConversationApiGeneration()
    vi.restoreAllMocks()
  })

  it('builds every conversation URL accurately for both new and legacy generations', () => {
    expect(conversationStreamPath('conv 1')).toBe('/v1/conversation/conv%201/stream')
    expect(conversationStreamPath('conv-1', { liveOnly: true })).toBe(
      '/v1/conversation/conv-1/stream?liveOnly=true'
    )
    expect(conversationResumePath('conv-1')).toBe('/v1/conversation/conv-1/resume')
    expect(conversationResumePath('conv-1', { childSessionId: 'child-9' })).toBe(
      '/v1/conversation/conv-1/resume?sessionId=child-9'
    )
    expect(conversationUnsendPath('conv-1', 'msg-2')).toBe(
      '/v1/conversation/conv-1/messages/msg-2'
    )
    expect(conversationRollbackPath('conv-1', 'run 3')).toBe(
      '/v1/conversation/conv-1/rollback?runId=run%203'
    )
    expect(conversationDeletePath('conv-1')).toBe('/v1/conversation/conv-1')
    expect(conversationStopPath('conv-1')).toBe('/v1/conversation/conv-1/stop')

    expect(conversationStreamPath('conv-1', undefined, 'session')).toBe(
      '/v1/session/conv-1/stream'
    )
    expect(conversationResumePath('conv-1', { childSessionId: 'child-9' }, 'session')).toBe(
      '/v1/session/conv-1/resume?sessionId=child-9'
    )
    expect(conversationDeletePath('conv-1', 'session')).toBe('/v1/session/conv-1')
  })

  it('falls back once on 404 via withConversationFallback and remembers session generation', async () => {
    const calledPaths: string[] = []
    const execute = vi.fn(async (path: string) => {
      calledPaths.push(path)
      if (path.startsWith('/v1/conversation/')) {
        throw new APIError('Not found', 404)
      }
      return 'ok'
    })

    const res1 = await withConversationFallback(
      (gen) => conversationDeletePath('conv-1', gen),
      execute
    )
    expect(res1).toBe('ok')
    expect(calledPaths).toEqual([
      '/v1/conversation/conv-1',
      '/v1/session/conv-1',
    ])
    expect(getConversationApiGeneration()).toBe('session')

    // Subsequent calls go straight to /v1/session/
    const res2 = await withConversationFallback(
      (gen) => conversationUnsendPath('conv-2', 'm-1', gen),
      execute
    )
    expect(res2).toBe('ok')
    expect(calledPaths).toEqual([
      '/v1/conversation/conv-1',
      '/v1/session/conv-1',
      '/v1/session/conv-2/messages/m-1',
    ])
  })

  it('does not fall back on 409 conflict', async () => {
    const execute = vi.fn(async () => {
      throw new APIError('Conflict', 409)
    })

    await expect(
      withConversationFallback(
        (gen) => conversationRollbackPath('conv-1', 'run-1', gen),
        execute
      )
    ).rejects.toThrow('Conflict')

    expect(execute).toHaveBeenCalledTimes(1)
    expect(getConversationApiGeneration()).toBe('conversation')
  })

  it('falls back once on 404 for fetchWithConversationFallback and remembers session generation', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response('{}', { status: 202 }))
      .mockResolvedValueOnce(new Response('{}', { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)

    const first = await fetchWithConversationFallback((gen) =>
      `http://localhost:8080${conversationResumePath('conv-1', { childSessionId: 'child-1' }, gen)}`
    )
    expect(first.response.status).toBe(202)
    expect(first.url).toBe('http://localhost:8080/v1/session/conv-1/resume?sessionId=child-1')
    expect(getConversationApiGeneration()).toBe('session')

    const second = await fetchWithConversationFallback((gen) =>
      `http://localhost:8080${conversationResumePath('conv-2', undefined, gen)}`
    )
    expect(second.url).toBe('http://localhost:8080/v1/session/conv-2/resume')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('does not fall back on 409 in fetchWithConversationFallback', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
    vi.stubGlobal('fetch', fetchMock)

    const res = await fetchWithConversationFallback((gen) =>
      `http://localhost:8080${conversationResumePath('conv-1', undefined, gen)}`
    )
    expect(res.response.status).toBe(409)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(getConversationApiGeneration()).toBe('conversation')
  })

  it('fetchWithConversationFallback cancels the 404 response body before retrying legacy path (R6)', async () => {
    const cancelSpy = vi.fn().mockResolvedValue(undefined)
    const body = new ReadableStream({
      cancel: cancelSpy,
    })
    const firstResponse = new Response(body, { status: 404 })
    const bodyCancelSpy = vi.spyOn(firstResponse.body!, 'cancel')

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(firstResponse)
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)

    const res = await fetchWithConversationFallback((gen) =>
      `http://localhost:8080${conversationResumePath('conv-cancel', undefined, gen)}`
    )
    expect(res.response.status).toBe(204)
    expect(bodyCancelSpy).toHaveBeenCalledTimes(1)
  })

  it('resumeInterrupt passes ?sessionId= for child sessions and handles 404 fallback', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)

    await resumeInterrupt(
      'conv-root',
      'int-1',
      { kind: 'DECISION', approved: true },
      'child-sess-7'
    )

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://localhost:8080/v1/conversation/conv-root/resume?sessionId=child-sess-7'
    )
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'http://localhost:8080/v1/session/conv-root/resume?sessionId=child-sess-7'
    )
    expect(getConversationApiGeneration()).toBe('session')
  })

  it('openManagedSessionStream uses /v1/conversation/stream and falls back on 404', async () => {
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"type":"RUN_FINISHED","threadId":"c1","runId":"r1"}\n\n'))
        controller.close()
      },
    })

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(
        new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
      )
    vi.stubGlobal('fetch', fetchMock)

    const onEvent = vi.fn()
    const onStatusChange = vi.fn()
    const handle = openManagedSessionStream('c1', {
      onEvent,
      onStatusChange,
      shouldReconnect: () => false,
    })

    await vi.waitFor(() => {
      expect(onEvent).toHaveBeenCalledTimes(1)
    })
    handle.close()

    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:8080/v1/conversation/c1/stream')
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://localhost:8080/v1/session/c1/stream')
    expect(getConversationApiGeneration()).toBe('session')
  })

  it('listSessions and getSession target Conversation and fall back to AgentSession on 400 or 404', async () => {
    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockRejectedValueOnce(new APIError('Unknown assetType', 400))
      .mockResolvedValueOnce({ items: [], totalCount: 0, pageSize: 20, pageNumber: 0, hasMore: false })

    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ id: 'c1', name: 'Chat 1', agentId: 'a1' })

    await listSessions()

    expect(postSpy).toHaveBeenCalledTimes(2)
    expect(postSpy.mock.calls[0]?.[1]).toMatchObject({ assetType: 'Conversation' })
    expect(postSpy.mock.calls[1]?.[1]).toMatchObject({ assetType: 'AgentSession' })
    expect(getConversationAssetType()).toBe('AgentSession')

    await getSession('c1')
    expect(getSpy).toHaveBeenCalledWith('/v1/catalog/AgentSession/c1', undefined)
  })

  it('stopConversation posts to /v1/conversation/{id}/stop without falling back to /v1/session/ on 404 (S6)', async () => {
    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockRejectedValueOnce(new APIError('Not found', 404))

    await expect(stopConversation('conv-stop')).rejects.toThrow('Not found')
    expect(postSpy).toHaveBeenCalledTimes(1)
    expect(postSpy).toHaveBeenCalledWith('/v1/conversation/conv-stop/stop', undefined, undefined)
    expect(getConversationApiGeneration()).toBe('conversation')

    expect(isConversationStopSupported()).toBe(true)
    markConversationStopUnsupported()
    expect(isConversationStopSupported()).toBe(false)
  })
})

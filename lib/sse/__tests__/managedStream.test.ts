import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { openManagedSessionStream } from '../managedStream'
import { resetConversationApiGeneration } from '@/lib/api/conversationPaths'

describe('managedStream inactivity timeout (S4)', () => {
  beforeEach(() => {
    resetConversationApiGeneration()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('marks the connection as reconnecting and reconnects if 45 seconds pass with no events', async () => {
    let connectCount = 0
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(() => {
      connectCount += 1
      const stream = new ReadableStream({
        start() {
          // Leave stream open without sending events or keep_alive
        },
      })
      return Promise.resolve(
        new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        })
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const statuses: string[] = []
    const handle = openManagedSessionStream('conv-silent', {
      onEvent: vi.fn(),
      onStatusChange: (status) => statuses.push(status),
      shouldReconnect: () => false,
    })

    // Flush initial async connect
    await vi.advanceTimersByTimeAsync(10)
    expect(connectCount).toBe(1)
    expect(statuses).toContain('connected')

    // Advance past 45 seconds of silence + initial 1s retry delay
    await vi.advanceTimersByTimeAsync(46500)

    expect(statuses).toContain('connecting')
    expect(connectCount).toBeGreaterThanOrEqual(2)

    handle.close()
  })
})

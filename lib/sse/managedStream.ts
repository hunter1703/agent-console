/**
 * Reconnecting wrapper around the conversation event stream (via conversationPaths).
 *
 * Built on fetch + ReadableStream (via createAGUIStream) rather than native EventSource so a
 * failed stream-open carries its real HTTP status. EventSource has no such visibility — every
 * failure, from a genuine network drop to a 401/403/404 that will never succeed, fires the same
 * generic `onerror` — so a terminal auth/not-found error used to burn through the full
 * exponential backoff (~31s across 5 attempts) before ever surfacing to the user. Terminal
 * statuses now fail fast instead.
 *
 * Once the response is open, "the server closed the response after finishing" is still
 * indistinguishable from "the connection genuinely dropped" — both just end the stream.
 * Reconnecting unconditionally is still safe: the backend's terminal-session path
 * (subscribeToSession) responds to an already-finished session with its full history and
 * completes almost immediately, so a reconnect against a session that's truly done is cheap
 * and self-limits. `shouldReconnect` is the caller's signal for whether it's worth retrying at
 * all — pass a check like "is this session still marked isStreaming" so a session with nothing
 * left to say doesn't get retried forever.
 */

import {
  conversationStreamPath,
  fetchWithConversationFallback,
} from '@/lib/api/conversationPaths'

export interface SessionStreamHandle {
  readonly url: string
  readonly readyState: number
  close(): void
}

export type ManagedStreamStatus = 'connected' | 'connecting' | 'disconnected' | 'error'

export interface ManagedStreamStatusMeta {
  isReconnecting: boolean
}

interface ManagedSessionStreamOptions {
  /** Raw SSE data payload for one event — feed straight into AGUIEventHandler.handleEvent. */
  onEvent: (rawData: string) => void
  onStatusChange: (status: ManagedStreamStatus, meta?: ManagedStreamStatusMeta) => void
  /** Called before each reconnect attempt; return false to stop retrying. */
  shouldReconnect: () => boolean
  /**
   * Subscribe to live events only, skipping the replayed history (the backend's `liveOnly`).
   * Use it once the caller already holds the session's committed history.
   */
  liveOnly?: boolean
  maxAttempts?: number
  /** Maximum total duration (ms) spent retrying after a drop before reporting error (default ~30s). */
  maxReconnectDurationMs?: number
  /** Start in reconnecting mode (keeps pill visible until an event arrives on reconnect). */
  initialReconnect?: boolean
  /** Silence threshold before reconnecting (defaults to 45 seconds for backend keep_alive). */
  inactivityTimeoutMs?: number
}

const BASE_DELAY_MS = 1000
const MAX_DELAY_MS = 16000
export const MAX_RECONNECT_DURATION_MS = 30000
const DEFAULT_INACTIVITY_TIMEOUT_MS = 45000

// Statuses that will never succeed on retry — the same request against the same URL will
// fail the same way every time, so retrying just delays surfacing the real problem.
const TERMINAL_HTTP_STATUSES = new Set([401, 403, 404])

// Mirrors the EventSource readyState contract that callers (useSessionStream.ts) already
// check against — no DOM EventSource instance exists here, these are just its numeric values.
const READY_STATE = { CONNECTING: 0, OPEN: 1, CLOSED: 2 } as const

export function openManagedSessionStream(
  sessionId: string,
  options: ManagedSessionStreamOptions
): SessionStreamHandle {
  const maxAttempts = options.maxAttempts ?? 5
  const maxReconnectDurationMs = options.maxReconnectDurationMs ?? MAX_RECONNECT_DURATION_MS
  const inactivityTimeoutMs = options.inactivityTimeoutMs ?? DEFAULT_INACTIVITY_TIMEOUT_MS
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'
  let currentUrl = `${baseUrl}${conversationStreamPath(sessionId, { liveOnly: options.liveOnly })}`

  let closed = false
  let attempt = 0
  let reconnectStartedAt: number | null = options.initialReconnect ? Date.now() : null
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let inactivityTimer: ReturnType<typeof setTimeout> | null = null
  let abortController: AbortController | null = null
  let readyState: number = READY_STATE.CONNECTING

  const clearInactivityTimer = () => {
    if (inactivityTimer) {
      clearTimeout(inactivityTimer)
      inactivityTimer = null
    }
  }

  const scheduleRetryOrFail = (forceReconnect = false) => {
    clearInactivityTimer()
    readyState = READY_STATE.CLOSED
    const wantReconnect = forceReconnect || options.shouldReconnect()
    if (!wantReconnect) {
      reconnectStartedAt = null
      options.onStatusChange('disconnected', { isReconnecting: false })
      return
    }
    if (reconnectStartedAt === null) {
      reconnectStartedAt = Date.now()
    }
    const elapsed = Date.now() - reconnectStartedAt
    if (attempt >= maxAttempts || elapsed >= maxReconnectDurationMs) {
      reconnectStartedAt = null
      options.onStatusChange('disconnected', { isReconnecting: false })
      options.onStatusChange('error', { isReconnecting: false })
      return
    }
    options.onStatusChange('connecting', { isReconnecting: true })
    const rawDelay = Math.min(BASE_DELAY_MS * 2 ** attempt, MAX_DELAY_MS)
    const remaining = maxReconnectDurationMs - elapsed
    const delay = Math.max(0, Math.min(rawDelay, remaining))
    attempt += 1
    retryTimer = setTimeout(connect, delay)
  }

  const connect = () => {
    if (closed) return
    clearInactivityTimer()
    readyState = READY_STATE.CONNECTING
    const controller = new AbortController()
    abortController = controller
    let timedOut = false
    let receivedAnyEvent = false

    const resetInactivityTimer = () => {
      clearInactivityTimer()
      inactivityTimer = setTimeout(() => {
        if (closed || controller.signal.aborted) return
        timedOut = true
        controller.abort()
        scheduleRetryOrFail(true)
      }, inactivityTimeoutMs)
    }

    void (async () => {
      try {
        const { response, url } = await fetchWithConversationFallback(
          (generation) =>
            `${baseUrl}${conversationStreamPath(sessionId, { liveOnly: options.liveOnly }, generation)}`,
          { signal: controller.signal, credentials: 'include' }
        )
        currentUrl = url
        if (closed || timedOut) return

        if (!response.ok || !response.body) {
          if (TERMINAL_HTTP_STATUSES.has(response.status)) {
            readyState = READY_STATE.CLOSED
            reconnectStartedAt = null
            options.onStatusChange('disconnected', { isReconnecting: false })
            options.onStatusChange('error', { isReconnecting: false })
            return
          }
          scheduleRetryOrFail(reconnectStartedAt !== null)
          return
        }

        readyState = READY_STATE.OPEN
        if (reconnectStartedAt === null) {
          options.onStatusChange('connected', { isReconnecting: false })
        }
        resetInactivityTimer()

        const { createAGUIStream } = await import('./streaming')
        const stream = await createAGUIStream(response.body)
        let sawStreamError = false
        for await (const update of stream) {
          if (closed || timedOut) return
          if (update.done) break
          if (update.error) {
            sawStreamError = true
            break
          }
          if (update.rawData) {
            if (!receivedAnyEvent) {
              receivedAnyEvent = true
              attempt = 0
              reconnectStartedAt = null
              options.onStatusChange('connected', { isReconnecting: false })
            }
            resetInactivityTimer()
            options.onEvent(update.rawData)
          }
        }

        if (closed || timedOut) return
        // Stream ended with zero events (busy/restarting server) or stream error:
        // treat identically to a dropped connection, not a finished answer.
        scheduleRetryOrFail(sawStreamError || !receivedAnyEvent)
      } catch {
        if (closed || timedOut || controller.signal.aborted) return
        scheduleRetryOrFail(reconnectStartedAt !== null)
      }
    })()
  }

  connect()

  return {
    get url() {
      return currentUrl
    },
    get readyState() {
      return readyState
    },
    close() {
      closed = true
      readyState = READY_STATE.CLOSED
      clearInactivityTimer()
      if (retryTimer) clearTimeout(retryTimer)
      abortController?.abort()
    },
  }
}

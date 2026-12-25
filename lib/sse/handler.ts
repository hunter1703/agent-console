/**
 * AGUI Event Handler
 *
 * Processes AGUI events and updates the chat store accordingly.
 * Handles all event types including messages, tool calls, reasoning, and interrupts.
 *
 * Deduplication uses canonical entity IDs (runId, toolCallId, and messageId normalized via
 * canonicalStreamId — see ./id.ts) rather than stream-position counters, so it works
 * correctly across both invoke streams (live-only) and GET session streams (replay + live)
 * without needing to coordinate offsets, and survives the backend minting a different raw
 * messageId/stepName for the same logical event depending on which endpoint served it.
 *
 * Dedup state is intentionally NOT reset around a reconnect: every GET session-stream
 * connection replays the full committed history from scratch (there is no server-side
 * "you already saw this" state carried between connections), so treating "replay just
 * started" as "wipe everything and trust only the replay" would just re-run every mutation
 * a second time for no reason. Instead, every mutation here is written to be idempotent
 * under re-delivery, so replayed events safely merge into whatever's already known rather
 * than requiring a clean slate.
 */

import {
  AGUIEvent,
  parseAGUIEvent,
  isMetaEvent,
  TOKEN_USAGE_META_TYPE,
  type MetaEvent,
  type TokenUsagePayload,
  type CustomEvent,
  type RunStartedEvent,
  type RunFinishedEvent,
  type RunErrorEvent,
  type TextMessageStartEvent,
  type TextMessageChunkEvent,
  type TextMessageEndEvent,
  type ToolCallStartEvent,
  type ToolCallArgsEvent,
  type ToolCallEndEvent,
  type ToolCallResultEvent,
  type ReasoningStartEvent,
  type ReasoningMessageStartEvent,
  type ReasoningMessageChunkEvent,
  type ReasoningMessageContentEvent,
  type ReasoningMessageEndEvent,
  type ReasoningEndEvent,
  isRunStartedEvent,
  isRunFinishedEvent,
  isRunErrorEvent,
  isStepStartedEvent,
  isStepFinishedEvent,
  isTextMessageStartEvent,
  isTextMessageChunkEvent,
  isTextMessageEndEvent,
  isToolCallStartEvent,
  isToolCallArgsEvent,
  isToolCallEndEvent,
  isToolCallResultEvent,
  isInterruptRequestedEvent,
  isResumedEvent,
  isAttachmentEvent,
  isMessageReceivedEvent,
  isMessageUnsentEvent,
  isRejectedResponseEvent,
  isCompactionEvent,
  isKeepAliveEvent,
  isReasoningStartEvent,
  isReasoningMessageStartEvent,
  isReasoningMessageChunkEvent,
  isReasoningMessageContentEvent,
  isReasoningMessageEndEvent,
  isReasoningEndEvent,
  isPlanningToolCall,
  isStandardToolCall
} from './events'

import { useChatStore, type ActiveToolCall, type ChatSession } from '../store/chat'
import { useInterruptStore } from '../stores/interruptStore'
import { useMemoryNoticeStore } from '../stores/memoryNoticeStore'
import { ENABLE_MEMORY_API, ENABLE_MEMORY_PANEL, saveMemory } from '../api/memory'
import type { ToolCall, ToolCallResult } from '../api/types'
import type { TaskStatus } from '@/types/planning'
import { canonicalStreamId } from './id'
import { cleanMessageContent } from '../utils'

export class AGUIEventHandler {
  // Per-session sets of already-processed entity IDs (runId / messageId / toolCallId).
  // Start events are gated by these sets; downstream chunk/end events are naturally
  // skipped because their corresponding store entries don't exist.
  private processedRunIds: Map<string, Set<string>> = new Map()
  private processedMessageIds: Map<string, Set<string>> = new Map()
  private processedToolCallIds: Map<string, Set<string>> = new Map()
  // Maps runId → agentId so every event in a run can be attributed to the right agent.
  private runAgentIds: Map<string, string> = new Map()
  // Runs started by another run — a sub-agent's — as announced by RUN_STARTED's parentRunId.
  private childRunIds: Set<string> = new Set()
  // The currently-open outer reasoning block id per session. REASONING_MESSAGE_START carries
  // no link to its parent block on the wire — the protocol relies on stream order instead
  // (a REASONING_START always immediately precedes its child REASONING_MESSAGE_START events).
  private openReasoningBlockId: Map<string, string> = new Map()
  // Maps sessionId → the run its stream announced last. A user message's own event arrives inside
  // the run that took it, so this is the run a rollback of that message targets.
  private currentRunIds: Map<string, string> = new Map()
  // Maps sessionId → the currently in-progress root run id (cleared on its RUN_FINISHED / RUN_ERROR).
  private activeRunIds: Map<string, string> = new Map()
  // Per-session set of root run ids that have already completed/failed.
  private finishedRunIds: Map<string, Set<string>> = new Map()
  // Tracks per-(source, rawMessageId) accumulation so two interleaved sources never double-append.
  private sourceMessageBuffers: Map<
    string,
    { sessionId: string; canonicalId: string; role: 'user' | 'assistant' | 'system'; content: string }
  > = new Map()
  // Maps canonicalId → the active source buffer key currently driving chatStore.streamingMessages.
  private primaryMessageSourceKey: Map<string, string> = new Map()

  private getChatStore() {
    return useChatStore.getState()
  }

  private logDevWarning(message: string, ...args: unknown[]): void {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(message, ...args)
    }
  }

  private isRunFinished(sessionId: string, runId: string): boolean {
    return Boolean(this.finishedRunIds.get(sessionId)?.has(runId))
  }

  private markRunFinished(sessionId: string, runId: string): void {
    if (!this.finishedRunIds.has(sessionId)) {
      this.finishedRunIds.set(sessionId, new Set())
    }
    this.finishedRunIds.get(sessionId)!.add(runId)
  }

  /**
   * Transfers primary message buffer ownership when a short-lived stream (e.g. 'invoke') closes
   * and hands recovery over to the single managed conversation stream ('managed').
   */
  handoffStreamSource(sessionId: string, fromSourceId: string, toSourceId: string): void {
    const prefix = `${fromSourceId}:`
    for (const [key, buf] of Array.from(this.sourceMessageBuffers.entries())) {
      if (buf.sessionId === sessionId && key.startsWith(prefix)) {
        const rawId = key.slice(prefix.length)
        const nextKey = `${toSourceId}:${rawId}`
        this.sourceMessageBuffers.delete(key)
        this.sourceMessageBuffers.set(nextKey, { ...buf })
        if (this.primaryMessageSourceKey.get(buf.canonicalId) === key) {
          this.primaryMessageSourceKey.set(buf.canonicalId, nextKey)
        }
      }
    }
  }

  /**
   * Clear dedup state for a session. NOT part of the reconnect flow (see class doc) — call
   * this only when a session's client-side state is itself being discarded (e.g. removed
   * from the store), so the Maps don't grow unbounded across many sessions in one tab.
   */
  resetSessionIndex(sessionId: string): void {
    this.processedRunIds.delete(sessionId)
    this.processedMessageIds.delete(sessionId)
    this.processedToolCallIds.delete(sessionId)
    this.openReasoningBlockId.delete(sessionId)
    this.currentRunIds.delete(sessionId)
    this.activeRunIds.delete(sessionId)
    this.finishedRunIds.delete(sessionId)
    for (const [key, buf] of this.sourceMessageBuffers.entries()) {
      if (buf.sessionId === sessionId) {
        this.sourceMessageBuffers.delete(key)
        this.primaryMessageSourceKey.delete(buf.canonicalId)
      }
    }
    // Clear run→agent mappings for this session's runs
    // (we can't easily scope by session, so we clear all — safe since streams are per-session)
    this.runAgentIds.clear()
    this.childRunIds.clear()
  }

  private seenRun(sessionId: string, runId: string): boolean {
    if (!this.processedRunIds.has(sessionId)) this.processedRunIds.set(sessionId, new Set())
    const set = this.processedRunIds.get(sessionId)!
    if (set.has(runId)) return true
    set.add(runId)
    return false
  }

  private seenMessage(sessionId: string, messageId: string): boolean {
    if (!this.processedMessageIds.has(sessionId)) this.processedMessageIds.set(sessionId, new Set())
    const set = this.processedMessageIds.get(sessionId)!
    if (set.has(messageId)) return true
    set.add(messageId)
    return false
  }

  private seenToolCall(sessionId: string, toolCallId: string): boolean {
    if (!this.processedToolCallIds.has(sessionId)) this.processedToolCallIds.set(sessionId, new Set())
    const set = this.processedToolCallIds.get(sessionId)!
    if (set.has(toolCallId)) return true
    set.add(toolCallId)
    return false
  }

  /**
   * Entry point for every SSE transport (fetch-based invoke stream, fetch-based GET session
   * stream — see lib/sse/managedStream.ts). Runs through the same dedup gates regardless of
   * source: harmless on an already-unique live stream, and load-bearing when a dropped invoke
   * stream falls back to a GET stream reconnect mid-conversation.
   */
  handleEvent(rawData: string, sessionId: string, sourceId = 'default'): void {
    const aguiEvent = parseAGUIEvent(rawData)
    if (!aguiEvent) return
    try {
      this.processEvent(aguiEvent, sessionId, sourceId)
    } catch (error) {
      console.error('Error processing AGUI event:', error, aguiEvent)
    }
  }

  private processEvent(event: AGUIEvent, sessionId: string, sourceId = 'default'): void {
    if (process.env.NODE_ENV === 'development') {
      console.log('AGUI Event:', event.type, event)
    }

    if (isRunStartedEvent(event)) {
      const isReplay = this.seenRun(sessionId, event.runId)
      // Recorded before returning on replay: replayed RUN_STARTED still orders messages under that
      // run for rollback, unless a newer root run is currently live on this session.
      if (!event.parentRunId) {
        const session = this.getChatStore().sessions[sessionId]
        const activeRunId = this.activeRunIds.get(sessionId)
        const hasLiveOtherRun = Boolean(
          session?.isStreaming && activeRunId && activeRunId !== event.runId
        )
        if (!hasLiveOtherRun && (!isReplay || !this.isRunFinished(sessionId, event.runId))) {
          this.currentRunIds.set(sessionId, event.runId)
          if (!this.isRunFinished(sessionId, event.runId)) {
            this.activeRunIds.set(sessionId, event.runId)
          }
        }
      }
      if (isReplay) return
      this.handleRunStarted(event, sessionId)
    } else if (isRunFinishedEvent(event)) {
      this.handleRunFinished(event, sessionId)
    } else if (isRunErrorEvent(event)) {
      this.handleRunError(event, sessionId)
    } else if (isStepStartedEvent(event) || isStepFinishedEvent(event)) {
      // informational only
    } else if (isTextMessageStartEvent(event)) {
      // Not gated by seenMessage: a START always (re)initializes the streaming buffer for
      // its canonical id. This is required for replay correctness — see handleTextMessageStart.
      this.handleTextMessageStart(event, sessionId, sourceId)
    } else if (isTextMessageChunkEvent(event)) {
      this.handleTextMessageChunk(event, sessionId, sourceId)
    } else if (isTextMessageEndEvent(event)) {
      this.handleTextMessageEnd(event, sessionId, sourceId)
    } else if (isToolCallStartEvent(event)) {
      if (this.seenToolCall(sessionId, event.toolCallId)) return
      this.handleToolCallStart(event, sessionId)
    } else if (isToolCallArgsEvent(event)) {
      this.handleToolCallArgs(event, sessionId)
    } else if (isToolCallEndEvent(event)) {
      this.handleToolCallEnd(event, sessionId)
    } else if (isToolCallResultEvent(event)) {
      this.handleToolCallResult(event, sessionId)
    } else if (isReasoningStartEvent(event)) {
      // Not gated by seenMessage, same reasoning as TEXT_MESSAGE_START above: this is what
      // (re-)arms openReasoningBlockId, which every downstream REASONING_MESSAGE_* event
      // needs to find its parent block. Gating this on "already seen" meant a reconnect
      // mid-block would skip re-arming it, silently freezing that block (and any later
      // reasoning in the same session) for good — addReasoningBlock is idempotent so
      // re-delivery here is safe.
      this.handleReasoningStart(event, sessionId)
    } else if (isReasoningMessageStartEvent(event)) {
      this.handleReasoningMessageStart(event, sessionId)
    } else if (isReasoningMessageChunkEvent(event) || isReasoningMessageContentEvent(event)) {
      this.handleReasoningMessageContent(event, sessionId)
    } else if (isReasoningMessageEndEvent(event)) {
      this.handleReasoningMessageEnd(event, sessionId)
    } else if (isReasoningEndEvent(event)) {
      this.handleReasoningEnd(event, sessionId)
    } else if (event.type === 'CUSTOM') {
      this.handleCustomEvent(event as CustomEvent, sessionId)
    } else if (isMetaEvent(event)) {
      this.handleMetaEvent(event, sessionId)
    } else {
      this.logDevWarning('Unknown AGUI event type:', (event as { type?: unknown }).type)
    }
  }

  private handleMetaEvent(event: MetaEvent, sessionId: string): void {
    if (event.metaType === TOKEN_USAGE_META_TYPE) {
      this.getChatStore().recordTokenUsage(sessionId, event.payload as TokenUsagePayload)
    }
  }

  private handleRunStarted(event: RunStartedEvent, sessionId: string): void {
    if (!isRunStartedEvent(event)) return

    // Use the provided sessionId instead of event.threadId
    const chatStore = this.getChatStore()
    const existingSession = chatStore.sessions[sessionId]

    // The wire event carries the agent id as rawEvent.author, not the typed `agentId`
    // field (which real payloads never populate) — track it per-run so interrupt/message
    // attribution for nested/sub-agent runs can look it up later.
    const runAgentId = event.agentId || (event.rawEvent?.author as string | undefined)
    if (event.runId && runAgentId) {
      this.runAgentIds.set(event.runId, runAgentId)
    }

    if (!existingSession) {
      const now = new Date().toISOString()
      chatStore.addSession({
        id: sessionId,
        name: '',
        sessionId,
        agentId: runAgentId || '',
        messages: [],
        isStreaming: runAgentId !== 'user',
        lastRunFailed: false,
        lastRunError: undefined,
        userStoppedRun: false,
        connectionStatus: 'connected',
        messageCount: 0,
        createdTime: now,
        updatedTime: now,
        lastActivity: now,
        toolCalls: {},
        corrections: {},
        activePlan: null,
        timeline: [],
      })
    } else {
      const updates: Partial<ChatSession> = { connectionStatus: 'connected' }
      if (!event.parentRunId) {
        updates.lastRunFailed = false
        updates.lastRunError = undefined
        updates.userStoppedRun = false
      }
      if (runAgentId !== 'user') updates.isStreaming = true
      chatStore.updateSession(sessionId, updates)
    }

    // Set as active if it's the first session or if no active session
    if (!chatStore.activeSessionId) {
      chatStore.setActiveSession(sessionId)
    }

    // A run with a parentRunId was started by another run (a sub-agent's). Remembered so that a
    // RUN_ERROR for it is shown against that sub-agent instead of ending the whole session.
    if (event.runId && event.parentRunId) {
      this.childRunIds.add(event.runId)
    }
  }

  private handleRunFinished(event: RunFinishedEvent, sessionId: string): void {
    if (!isRunFinishedEvent(event)) return

    const eventRunId = event.runId || (typeof event.rawEvent?.runId === 'string' ? event.rawEvent.runId : undefined)
    if (eventRunId && this.childRunIds.has(eventRunId)) {
      return
    }
    const wasAlreadyFinished = Boolean(eventRunId && this.isRunFinished(sessionId, eventRunId))
    if (eventRunId) {
      this.markRunFinished(sessionId, eventRunId)
    }

    const chatStore = this.getChatStore()
    const session = chatStore.sessions[sessionId]
    const currentRunId = this.currentRunIds.get(sessionId)
    const activeRunId = this.activeRunIds.get(sessionId)
    const otherRunInProgress = Boolean(
      session?.isStreaming &&
      activeRunId &&
      eventRunId &&
      activeRunId !== eventRunId
    )

    if (eventRunId && currentRunId && eventRunId !== currentRunId && otherRunInProgress) {
      return
    }
    if (otherRunInProgress) {
      return
    }

    if (!eventRunId || activeRunId === eventRunId) {
      this.activeRunIds.delete(sessionId)
    }

    chatStore.commitIncompleteStreamingMessages(sessionId)
    chatStore.updateSession(sessionId, {
      isStreaming: false,
      lastRunFailed: false,
      lastRunError: undefined,
      status:
        session?.status === 'INIT' || session?.status === 'RUNNING'
          ? undefined
          : session?.status,
      lastActivity: new Date().toISOString(),
      ...(wasAlreadyFinished
        ? {}
        : { runFinishedCount: (session?.runFinishedCount ?? 0) + 1 }),
    })
  }

  private handleRunError(event: RunErrorEvent, sessionId: string): void {
    if (!isRunErrorEvent(event)) return

    // The failed run travels in rawEvent.runId, since RUN_ERROR itself has no run field.
    const failedRunId = event.runId || (typeof event.rawEvent?.runId === 'string' ? event.rawEvent.runId : undefined)
    if (failedRunId && this.childRunIds.has(failedRunId)) {
      this.handleChildRunError(event, sessionId, failedRunId)
      return
    }
    if (failedRunId) {
      this.markRunFinished(sessionId, failedRunId)
    }

    const chatStore = this.getChatStore()
    const now = new Date().toISOString()
    const existing = chatStore.sessions[sessionId]
    const currentRunId = this.currentRunIds.get(sessionId)
    const activeRunId = this.activeRunIds.get(sessionId)
    const otherRunInProgress = Boolean(
      existing?.isStreaming &&
      activeRunId &&
      failedRunId &&
      activeRunId !== failedRunId
    )

    if (otherRunInProgress || (failedRunId && currentRunId && failedRunId !== currentRunId && existing?.isStreaming)) {
      return
    }

    if (!failedRunId || activeRunId === failedRunId) {
      this.activeRunIds.delete(sessionId)
    }

    const rawMessage = typeof event.message === 'string' && event.message.trim()
      ? event.message.trim()
      : undefined

    // Clear streaming buffers cleanly and record root run failure (unless stopped by the user).
    // Raw backend message is stored separately so FailedReplyCard can show it to admins only.
    chatStore.commitIncompleteStreamingMessages(sessionId)
    chatStore.updateSession(sessionId, {
      isStreaming: false,
      lastRunFailed: existing?.userStoppedRun ? false : true,
      lastRunError: rawMessage,
      status:
        existing?.status === 'INIT' || existing?.status === 'RUNNING'
          ? undefined
          : existing?.status,
      lastActivity: now,
    })
  }

  // A sub-agent's failure does not end the session: its parent is told through its tool result
  // and carries on. The error is shown against the sub-agent and the session keeps streaming.
  private handleChildRunError(event: RunErrorEvent, sessionId: string, failedRunId: string): void {
    const chatStore = this.getChatStore()
    const agentId =
      (event.rawEvent?.author as string | undefined) || this.runAgentIds.get(failedRunId) || 'sub-agent'
    const now = new Date().toISOString()
    const errorMessageId = `error-${failedRunId}-${Date.now()}`

    chatStore.addMessage(sessionId, {
      id: errorMessageId,
      messageId: errorMessageId,
      sessionId,
      role: 'assistant',
      content: `❌ **Error in ${agentId}**: ${event.message || 'An error occurred'}`,
      createdTime: now,
      updatedTime: now,
    })
    chatStore.updateSession(sessionId, { lastActivity: now })
  }

  private handleTextMessageStart(event: TextMessageStartEvent, sessionId: string, sourceId = 'default'): void {
    if (!isTextMessageStartEvent(event)) return

    const chatStore = this.getChatStore()
    const messageId = canonicalStreamId(event.messageId)
    const author = event.rawEvent?.author as string | undefined
    const role = event.role || 'assistant'

    // A queued message that just joined a run can no longer be taken back, and that run is now the
    // one a rollback of it would target. Also record runId on assistant turns for "Try again".
    if (role === 'user') {
      chatStore.clearQueuedMessage(sessionId, messageId)
      const runId = event.runId || this.currentRunIds.get(sessionId)
      if (runId) chatStore.setMessageRunId(sessionId, messageId, runId)
    } else if (role === 'assistant') {
      const runId = event.runId || this.currentRunIds.get(sessionId)
      if (runId) chatStore.setMessageRunId(sessionId, messageId, runId)
    }

    // A session-stream replay resends every historical message's START, even ones already
    // fully committed here (from a live invoke stream, or an earlier pass of this same
    // replay). If we already have the final content, re-opening a streaming buffer for it
    // would transiently shadow the committed message with an empty one (streamingMessages
    // is checked before committed messages when rendering) — so this is a no-op instead.
    const session = chatStore.sessions[sessionId]
    const alreadyCommitted = session?.messages.some((m) => (m.messageId || m.id) === messageId)
    if (alreadyCommitted) {
      for (const [key, buf] of this.sourceMessageBuffers.entries()) {
        if (buf.sessionId === sessionId && buf.canonicalId === messageId) {
          this.sourceMessageBuffers.delete(key)
        }
      }
      this.primaryMessageSourceKey.delete(messageId)
      return
    }

    const bufferKey = `${sourceId}:${event.messageId}`
    this.sourceMessageBuffers.set(bufferKey, {
      sessionId,
      canonicalId: messageId,
      role,
      content: '',
    })

    const existingPrimary = this.primaryMessageSourceKey.get(messageId)
    if (!existingPrimary || existingPrimary === bufferKey) {
      // Primary source (first seen for this uncommitted message, or same source re-initializing
      // after a dropped partial stream) drives the visible streaming buffer.
      this.primaryMessageSourceKey.set(messageId, bufferKey)
      chatStore.startStreamingMessage(messageId, role)
    }

    const updates: Partial<ChatSession> = { connectionStatus: 'connected' }
    if (role !== 'user' && role !== 'system') updates.isStreaming = true
    chatStore.updateSession(sessionId, updates)

    // System messages are meant for the AI (e.g. scheduled instructions) — keep them
    // buffered/stored with `internal: true`, without adding a user-visible timeline bubble.
    if (role !== 'user' && role !== 'system') {
      chatStore.addTimelineItem(sessionId, { type: 'message', id: messageId, role: 'assistant', agentId: author })
    }
  }

  private handleTextMessageChunk(event: TextMessageChunkEvent, sessionId: string, sourceId = 'default'): void {
    if (!isTextMessageChunkEvent(event)) return

    // delta may be null for image-only user messages replayed from the backend
    if (!event.delta) return

    const chatStore = this.getChatStore()
    const messageId = canonicalStreamId(event.messageId)
    const bufferKey = `${sourceId}:${event.messageId}`
    const sourceBuffer = this.sourceMessageBuffers.get(bufferKey)
    if (sourceBuffer) {
      sourceBuffer.content += event.delta
    }

    const isPrimarySource =
      !this.primaryMessageSourceKey.has(messageId) ||
      this.primaryMessageSourceKey.get(messageId) === bufferKey
    const isActiveStream = Boolean(chatStore.streamingMessages[messageId]) && isPrimarySource
    if (isActiveStream) {
      chatStore.appendToStreamingMessage(messageId, event.delta)
    }

    const eventWithRole = event as TextMessageChunkEvent & { role?: string }
    const role = eventWithRole.role || (typeof event.rawEvent?.author === 'string' ? event.rawEvent.author : undefined) || chatStore.streamingMessages[messageId]?.role || 'assistant'
    const updates: Partial<ChatSession> = { connectionStatus: 'connected' }
    // Only a genuinely live chunk (one with an open streaming buffer) means the run is
    // still in progress. A session-stream replay resends every historical message's chunks
    // too, but handleTextMessageStart no-ops on those (alreadyCommitted) instead of opening
    // a buffer for them — so without this guard, replaying a finished session's history
    // would flip isStreaming back to true on every reconnect with nothing to ever set it
    // false again, since no RUN_FINISHED necessarily follows a replayed chunk. That kept
    // shouldReconnect() (lib/hooks/useSessionStream.ts) returning true forever, producing an
    // infinite reconnect loop against an already-finished session.
    if (role !== 'user' && role !== 'system' && isActiveStream) updates.isStreaming = true
    chatStore.updateSession(sessionId, updates)
  }

  private handleTextMessageEnd(event: TextMessageEndEvent, sessionId: string, sourceId = 'default'): void {
    if (!isTextMessageEndEvent(event)) return

    const chatStore = this.getChatStore()
    const messageId = canonicalStreamId(event.messageId)
    const bufferKey = `${sourceId}:${event.messageId}`
    const sourceBuffer = this.sourceMessageBuffers.get(bufferKey)
    const streamingMessage = chatStore.streamingMessages[messageId]

    if (streamingMessage) {
      chatStore.completeStreamingMessage(messageId)

      const rawContent = event.content || sourceBuffer?.content || streamingMessage.content
      const finalContent = cleanMessageContent(rawContent)
      const eventTime = event.timestamp
        ? new Date(event.timestamp).toISOString()
        : new Date().toISOString()

      const agentId = streamingMessage.role === 'assistant'
        ? (event.rawEvent?.author as string | undefined)
        : undefined
      const runId =
        streamingMessage.role === 'user' || streamingMessage.role === 'assistant'
          ? event.runId || this.currentRunIds.get(sessionId)
          : undefined
      const isInternal = streamingMessage.role === 'system'

      // Drain any attachments that arrived before this message was committed
      const pendingAttachments = chatStore.drainPendingAttachments(messageId)

      const mappedToolCalls: ToolCall[] = streamingMessage.toolCalls.map((tc) => {
        const resultObj = typeof tc.result === 'object' && tc.result !== null ? tc.result : undefined
        const result: ToolCallResult | undefined = resultObj
          ? {
              success: tc.status !== 'failed',
              ...(typeof resultObj.content === 'string' ? { content: resultObj.content } : {}),
              metadata: resultObj,
            }
          : undefined
        return {
          toolCallId: tc.toolCallId,
          toolName: tc.toolName,
          arguments: tc.arguments ?? {},
          result,
          status: tc.status,
          startTime: tc.startTime,
          endTime: tc.endTime,
        }
      })

      chatStore.addMessage(sessionId, {
        id: messageId,
        messageId: messageId,
        sessionId,
        role: streamingMessage.role,
        content: finalContent,
        ...(isInternal ? { internal: true } : {}),
        createdTime: eventTime,
        updatedTime: new Date().toISOString(),
        toolCalls: mappedToolCalls,
        metadata: agentId || runId ? { ...(agentId ? { agentId } : {}), ...(runId ? { runId } : {}) } : undefined,
        attachments: pendingAttachments.length > 0 ? pendingAttachments : undefined,
      })

      // A queued message's bubble already exists under this id, so addMessage kept that copy
      // instead; its run is recorded here either way.
      if (runId) chatStore.setMessageRunId(sessionId, messageId, runId)

      // handleTextMessageStart deliberately skipped placing a user message in the timeline
      // (see there for why) — addMessage above just had its one chance to reconcile this
      // against a pending optimistic echo (matching by content and renaming the echo's temp
      // id to this real one, in place). If that happened, the timeline already has a slot for
      // this id. Otherwise — no local echo existed to match (e.g. viewing another session, or
      // the echo already got swept up by a different match) — give it one now.
      if (streamingMessage.role === 'user') {
        const session = chatStore.sessions[sessionId]
        const alreadyInTimeline = session?.timeline.some((t) => t.id === messageId)
        if (!alreadyInTimeline) {
          chatStore.addTimelineItem(sessionId, { type: 'message', id: messageId, role: 'user' })
        }
      }
    }

    for (const [key, buf] of this.sourceMessageBuffers.entries()) {
      if (buf.sessionId === sessionId && buf.canonicalId === messageId) {
        this.sourceMessageBuffers.delete(key)
      }
    }
    this.primaryMessageSourceKey.delete(messageId)
  }

  private handleToolCallStart(event: ToolCallStartEvent, sessionId: string): void {
    if (!isToolCallStartEvent(event)) return

    const toolName = event.toolCallName
    if (!toolName) {
      console.error('Tool call start event missing toolCallName:', event)
      return
    }

    const chatStore = this.getChatStore()
    const author = event.rawEvent?.author as string | undefined
    chatStore.startToolCall(sessionId, {
      toolCallId: event.toolCallId,
      toolName,
      status: 'pending',
      arguments: {},
      parentMessageId: event.parentMessageId,
      agentId: author,
    })

    // Handle different tool types with specific UI updates
    if (isPlanningToolCall(toolName)) {
      if (toolName === 'create_plan' && !this.hasOpenPlan(sessionId)) {
        // The plan widget is anchored at the create_plan event position. A call made while a plan
        // is open is refused by the engine, so it neither adds a card nor replaces the plan shown.
        console.log('📍 Adding plan to timeline:', { sessionId, toolCallId: event.toolCallId })
        chatStore.addTimelineItem(sessionId, { type: 'plan', id: event.toolCallId })
      }
      this.handlePlanningToolStart({ ...event, toolName }, sessionId)
    } else {
      // All non-planning tools get a tool_call timeline item so they are visible in the chat.
      chatStore.addTimelineItem(sessionId, { type: 'tool_call', id: event.toolCallId })
      if (isStandardToolCall(toolName)) {
        this.handleStandardToolStart({ ...event, toolName })
      }
    }
  }

  private handleToolCallArgs(event: ToolCallArgsEvent, sessionId: string): void {
    if (!isToolCallArgsEvent(event)) return

    const chatStore = this.getChatStore()
    const session = chatStore.sessions[sessionId]
    const existingToolCall = session?.toolCalls[event.toolCallId]
    // TOOL_CALL_START is gated (toolCallId is a stable id, unlike messageId — see ./id.ts),
    // but ARGS/END/RESULT are not, since they're only ever expected once each per call. A
    // session-stream replay resends them anyway for every historical tool call, so a call
    // that's already 'completed' here means this delta is a stale re-delivery — reprocessing
    // it would revert the call to 'running' and re-accumulate onto already-final arguments.
    if (existingToolCall && existingToolCall.status !== 'completed') {
      const currentArgsString = existingToolCall.arguments?.raw || ''
      const newArgsString = currentArgsString + event.delta

      try {
        const parsedArgs = JSON.parse(newArgsString)
        chatStore.updateToolCall(sessionId, event.toolCallId, {
          arguments: parsedArgs,
          status: 'running',
        })
      } catch {
        chatStore.updateToolCall(sessionId, event.toolCallId, {
          arguments: {
            ...existingToolCall.arguments,
            raw: newArgsString,
          },
          status: 'running',
        })
      }
    }
  }

  private handleToolCallEnd(event: ToolCallEndEvent, sessionId: string): void {
    if (!isToolCallEndEvent(event)) return

    const chatStore = this.getChatStore()
    const existingToolCall = chatStore.sessions[sessionId]?.toolCalls[event.toolCallId]
    // See handleToolCallArgs — a replayed END for an already-completed call is a stale
    // re-delivery, not a genuine second completion.
    if (existingToolCall?.status === 'completed') return

    if (!event.arguments || event.arguments === 'undefined') {
      chatStore.updateToolCall(sessionId, event.toolCallId, { status: 'running' })
      return
    }

    try {
      const finalArgs = JSON.parse(event.arguments)
      chatStore.updateToolCall(sessionId, event.toolCallId, { arguments: finalArgs, status: 'running' })
    } catch (error) {
      console.error('Failed to parse final tool arguments:', error)
      chatStore.updateToolCall(sessionId, event.toolCallId, { status: 'running' })
    }
  }

  private handleToolCallResult(event: ToolCallResultEvent, sessionId: string): void {
    if (!isToolCallResultEvent(event)) return

    const chatStore = this.getChatStore()
    const toolCall = chatStore.sessions[sessionId]?.toolCalls[event.toolCallId]
    // See handleToolCallArgs — skip a replayed RESULT for a call that already has one;
    // rerunning its planning/standard-tool side effects on every reconnect is unnecessary
    // even where those side effects happen to be idempotent.
    if (toolCall?.status === 'completed') return

    chatStore.completeToolCall(sessionId, event.toolCallId, {
      content: event.content,
    })

    if (toolCall) {
      if (isPlanningToolCall(toolCall.toolName)) {
        this.handlePlanningToolResult(event, toolCall, sessionId)
      } else if (isStandardToolCall(toolCall.toolName)) {
        this.handleStandardToolResult(event, toolCall, sessionId)
      }
    }
  }

  private handleReasoningStart(event: ReasoningStartEvent, sessionId: string): void {
    if (!isReasoningStartEvent(event)) return

    const blockId = canonicalStreamId(event.messageId)
    const agentId = event.rawEvent?.agentId
    this.openReasoningBlockId.set(sessionId, blockId)
    this.getChatStore().addReasoningBlock(blockId, blockId)
    this.getChatStore().addTimelineItem(sessionId, { type: 'reasoning', id: blockId, agentId })
  }

  private handleReasoningMessageStart(event: ReasoningMessageStartEvent, sessionId: string): void {
    if (!isReasoningMessageStartEvent(event)) return

    const blockId = this.openReasoningBlockId.get(sessionId)
    if (!blockId) return
    // A new inner thought begins — seed an empty thought entry via appendToReasoningBlock
    this.getChatStore().appendToReasoningBlock(blockId, blockId, event.messageId, '')
  }

  private handleReasoningMessageContent(
    event: ReasoningMessageChunkEvent | ReasoningMessageContentEvent,
    sessionId: string
  ): void {
    if (!isReasoningMessageChunkEvent(event) && !isReasoningMessageContentEvent(event)) return
    if (!event.delta) return

    const blockId = this.openReasoningBlockId.get(sessionId)
    if (!blockId) return
    this.getChatStore().appendToReasoningBlock(blockId, blockId, event.messageId, event.delta)
  }

  private handleReasoningMessageEnd(event: ReasoningMessageEndEvent, sessionId: string): void {
    if (!isReasoningMessageEndEvent(event)) return
    // Thought is complete — no additional action needed; block completion arrives with REASONING_END
  }

  private handleReasoningEnd(event: ReasoningEndEvent, sessionId: string): void {
    if (!isReasoningEndEvent(event)) return

    const blockId = canonicalStreamId(event.messageId)
    this.getChatStore().completeReasoningBlock(blockId, blockId)
    this.openReasoningBlockId.delete(sessionId)
  }

  private handleCustomEvent(event: CustomEvent, sessionId: string): void {
    const chatStore = this.getChatStore()
    const interruptStore = useInterruptStore.getState()

    if (isInterruptRequestedEvent(event)) {
      // The run stays open while the backend waits for the answer, so no RUN_FINISHED turns the
      // streaming indicator off here: it is the user's turn. Clear any stale lastRunFailed.
      chatStore.updateSession(sessionId, {
        isStreaming: false,
        lastRunFailed: false,
        lastRunError: undefined,
      })
      const candidateInterruptSessionId =
        (event.value as { sessionId?: string }).sessionId ??
        (event.rawEvent as { sessionId?: string } | undefined)?.sessionId ??
        (typeof event.threadId === 'string' ? event.threadId : undefined)
      const childSessionId =
        candidateInterruptSessionId && candidateInterruptSessionId !== sessionId
          ? candidateInterruptSessionId
          : undefined

      interruptStore.addInterrupt({
        id: event.value.interruptId,
        sessionId,
        childSessionId,
        // A question carries choices or accepts typed text; an approval carries neither.
        type: event.value.options?.length || event.value.allowCustomAnswer ? 'TEXT' : 'DECISION',
        question: event.value.question,
        status: 'pending',
        options: event.value.options?.map((opt: string, idx: number) => ({
          id: idx.toString(),
          label: opt,
          value: opt,
        })),
        allowCustomAnswer: event.value.allowCustomAnswer,
        linkedToolCallId: event.value.originalToolCallId,
        requestingAgentId:
          (typeof event.rawEvent?.agentId === 'string' ? event.rawEvent.agentId : undefined) ||
          (typeof event.rawEvent?.author === 'string' ? event.rawEvent.author : undefined) ||
          (event.runId ? this.runAgentIds.get(event.runId) : chatStore.sessions[sessionId]?.agentId),
        createdAt: new Date().toISOString(),
      })
      // Insert confirmation after its linked tool call if one exists; otherwise append in arrival order.
      chatStore.addTimelineItem(
        sessionId,
        { type: 'interrupt', id: event.value.interruptId, linkedId: event.value.originalToolCallId },
        event.value.originalToolCallId
      )
    } else if (isResumedEvent(event)) {
      // Update regardless — if already resolved this is a no-op since updateInterrupt
      // only decrements pendingCount when transitioning from pending.
      interruptStore.updateInterrupt(
        event.value.interruptId,
        event.value.accepted ? 'resolved' : 'rejected',
        event.value.answer
      )
    } else if (isAttachmentEvent(event)) {
      // The attachment event may arrive before TEXT_MESSAGE_END commits the message.
      // Try to attach directly; if the message isn't committed yet, stage it as pending
      // so handleTextMessageEnd can pick it up when the message is committed.
      const attachment = {
        name: event.value.fileDetails.name,
        source: event.value.fileDetails.source,
        type: event.value.fileDetails.type,
        mimeType: event.value.fileDetails.mimeType,
        size: event.value.fileDetails.size,
      }
      const parentMessageId = canonicalStreamId(event.value.parentMessageId)
      const session = chatStore.sessions[sessionId]
      const alreadyCommitted = session?.messages.some(
        (m) => (m.messageId || m.id) === parentMessageId
      )
      if (alreadyCommitted) {
        chatStore.addAttachmentToMessage(sessionId, parentMessageId, attachment)
      } else {
        chatStore.stagePendingAttachment(parentMessageId, attachment)
      }
    } else if (isMessageReceivedEvent(event)) {
      // A message the backend queued while the agent was still busy with an earlier one. Its own
      // text events carry the same id once it joins the run, so this only seeds the bubble (for
      // this client or another one) and marks it as still takeable back.
      const messageId = canonicalStreamId(event.value.messageId)
      const now = new Date().toISOString()
      chatStore.addMessage(sessionId, {
        id: messageId,
        messageId,
        sessionId,
        role: 'user',
        content: event.value.text ?? '',
        createdTime: now,
        updatedTime: now,
      })
      // addMessage leaves a user message's timeline slot to the echo it replaces, and a queued
      // message has no such echo — without this its bubble would have nowhere to render.
      chatStore.addTimelineItem(sessionId, { type: 'message', id: messageId, role: 'user' })
      for (const fileDetails of event.value.attachments ?? []) {
        chatStore.stagePendingAttachment(messageId, {
          name: fileDetails.name,
          source: fileDetails.source,
          type: fileDetails.type,
          mimeType: fileDetails.mimeType,
          size: fileDetails.size,
        })
      }
      chatStore.markMessageQueued(sessionId, messageId)
    } else if (isMessageUnsentEvent(event)) {
      chatStore.removeMessage(sessionId, canonicalStreamId(event.value.messageId))
    } else if (isRejectedResponseEvent(event)) {
      // A reply a check rejected is not shown as a message: it is surfaced as a notice instead.
      const correctionId = `rejected-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      chatStore.addCorrectionEvent(sessionId, {
        correctionId,
        correctionType: 'rejected_response',
        code: 'rejected_response',
        message: event.value.text,
      })
      chatStore.addTimelineItem(sessionId, { type: 'correction', id: correctionId })
    } else if (isCompactionEvent(event)) {
      const correctionId = `compaction-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      chatStore.addCorrectionEvent(sessionId, {
        correctionId,
        correctionType: 'compaction',
        code: 'compaction',
        message: event.value.summary,
      })
      chatStore.addTimelineItem(sessionId, { type: 'correction', id: correctionId })
    } else if (isKeepAliveEvent(event)) {
      if (chatStore.sessions[sessionId]) {
        chatStore.updateSession(sessionId, { connectionStatus: 'connected' })
      }
    } else if (event.name === 'memory_saved' && ENABLE_MEMORY_PANEL) {
      const val = ((event as { value?: Record<string, unknown> }).value || {}) as Record<string, unknown>
      const memoryId = typeof val.memoryId === 'string' && val.memoryId ? val.memoryId : `mem-${Date.now()}`
      const fact = typeof val.fact === 'string' ? val.fact : ''
      const subject = typeof val.subject === 'string' ? val.subject : 'General'
      const source =
        typeof val.source === 'string'
          ? val.source
          : chatStore.sessions[sessionId]?.name || 'Recent chat'

      if (fact) {
        if (!ENABLE_MEMORY_API) {
          void saveMemory({ id: memoryId, subject, fact, source, sessionId })
        }
        useMemoryNoticeStore.getState().addNotice(sessionId, {
          memoryId,
          fact,
          subject,
        })
      }
    } else if (
      typeof event.name === 'string' &&
      ['rolled_back', 'rollback', 'rolled_back_event'].includes(event.name.toLowerCase())
    ) {
      const val =
        typeof event.value === 'object' && event.value !== null
          ? (event.value as { fromRunId?: unknown; runId?: unknown })
          : null
      const targetRunId =
        typeof val?.fromRunId === 'string' && val.fromRunId
          ? val.fromRunId
          : typeof val?.runId === 'string' && val.runId
          ? val.runId
          : undefined
      if (!targetRunId) return

      const session = chatStore.sessions[sessionId]
      const firstMessageOfRun = session?.messages.find(
        (m) => m.metadata?.runId === targetRunId
      )
      if (firstMessageOfRun) {
        chatStore.removeMessagesFrom(sessionId, firstMessageOfRun.messageId || firstMessageOfRun.id)
      }
    } else if (event.name === 'correction') {
      const correctionId = `correction-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      const val = (typeof event.value === 'object' && event.value !== null ? event.value : {}) as {
        correctionType?: string
        code?: string
        message?: string
        messages?: unknown[]
      }
      chatStore.addCorrectionEvent(sessionId, {
        correctionId,
        correctionType: val.correctionType || 'violation',
        code: val.code || 'unknown',
        message:
          val.message ||
          (Array.isArray(val.messages) ? val.messages.map(String).join('; ') : '') ||
          'Correction event received',
      })
      chatStore.addTimelineItem(sessionId, { type: 'correction', id: correctionId })
    } else {
      this.logDevWarning('Unknown AGUI custom event:', event.name)
    }
  }

  private hasOpenPlan(sessionId: string): boolean {
    const plan = this.getChatStore().sessions[sessionId]?.activePlan
    const status = plan?.status as string | undefined
    return !!plan && status !== 'COMPLETED' && status !== 'FAILED'
  }

  private handlePlanningToolStart(
    event: ToolCallStartEvent & { toolName: string; arguments?: { title?: string; goal?: string; tasks?: Array<{ name?: string; goal?: string; description?: string; status?: TaskStatus; parent?: string }> } },
    sessionId: string
  ): void {
    // When create_plan starts, seed an empty plan immediately so the card appears
    if (event.toolName === 'create_plan' && !this.hasOpenPlan(sessionId)) {
      const args = event.arguments ?? {}
      this.getChatStore().setActivePlan(sessionId, {
        planId: event.toolCallId,
        title: args.title ?? 'Planning…',
        goal: args.goal ?? '',
        status: 'IN_PROGRESS',
        tasks: (args.tasks ?? []).map((t) => ({
          name: t.name ?? '',
          goal: t.goal ?? '',
          description: t.description,
          status: t.status ?? 'TODO',
          parent: t.parent,
        })),
      })
    }
  }

  private handleStandardToolStart(event: ToolCallStartEvent & { toolName: string }): void {
    console.log('Standard tool started:', event.toolName, event.toolCallId)
  }

  private handlePlanningToolResult(
    event: ToolCallResultEvent,
    toolCall: ActiveToolCall,
    sessionId: string
  ): void {
    const chatStore = this.getChatStore()
    interface PlanArgsTask {
      name?: string
      task?: string
      goal?: string
      description?: string
      status?: TaskStatus
      parent?: string
    }
    const args = (toolCall.arguments ?? {}) as {
      title?: string
      goal?: string
      name?: string
      task?: string
      description?: string
      parent?: string
      tasks?: PlanArgsTask[]
    }

    interface PlanningToolResultPayload {
      error?: unknown
      createdPlan?: {
        planId: string
        title?: string
        goal?: string
        tasks?: Array<{
          name: string
          goal: string
          description?: string
          status: TaskStatus
          parent?: string
        }>
      }
      active_lineage?: Array<string | { name?: string }>
      active_task?: string | { name?: string }
      task?: {
        name?: string
        goal?: string
        description?: string
        parent?: string
      }
      abandoned_task?: string
      completed_task?: string
      next_task?: string
      plan_finished?: boolean
    }

    let parsed: PlanningToolResultPayload | null = null
    if (typeof event.content === 'string') {
      try {
        parsed = JSON.parse(event.content) as PlanningToolResultPayload
      } catch { /* ignore parse error */ }
    } else if (typeof event.content === 'object' && event.content !== null) {
      parsed = event.content as PlanningToolResultPayload
    }

    if (parsed?.error) {
      console.warn(`[handlePlanningToolResult] Tool call ${toolCall.toolName} returned error:`, parsed.error)
      return
    }

    switch (toolCall.toolName) {
      case 'create_plan': {
        if (parsed?.createdPlan) {
          chatStore.setActivePlan(sessionId, {
            planId: parsed.createdPlan.planId,
            title: parsed.createdPlan.title ?? args.title ?? 'Plan',
            goal: parsed.createdPlan.goal ?? args.goal ?? '',
            status: 'IN_PROGRESS',
            tasks: parsed.createdPlan.tasks ?? [],
          })
          break
        }
        chatStore.setActivePlan(sessionId, {
          planId: toolCall.toolCallId,
          title: args.title ?? 'Plan',
          goal: args.goal ?? '',
          status: 'IN_PROGRESS',
          tasks: (args.tasks ?? []).map((t) => ({
            name: t.name ?? t.task ?? '',
            goal: t.goal ?? '',
            description: t.description,
            status: t.status ?? 'TODO',
            parent: t.parent,
          })),
        })
        if (Array.isArray(parsed?.active_lineage)) {
          for (const lineageTask of parsed.active_lineage) {
            const name = typeof lineageTask === 'string' ? lineageTask : lineageTask?.name
            if (name) {
              chatStore.updatePlanTask(sessionId, name, { status: 'IN_PROGRESS' })
            }
          }
        } else if (parsed?.active_task) {
          const activeName = typeof parsed.active_task === 'string' ? parsed.active_task : parsed.active_task?.name
          if (activeName) {
            chatStore.updatePlanTask(sessionId, activeName, { status: 'IN_PROGRESS' })
          }
        }
        break
      }
      case 'add_task': {
        const name = parsed?.task?.name ?? args.name ?? args.task ?? ''
        if (name) {
          chatStore.upsertPlanTask(sessionId, {
            name,
            goal: parsed?.task?.goal ?? args.goal ?? '',
            description: parsed?.task?.description ?? args.description,
            status: 'TODO',
            parent: parsed?.task?.parent ?? args.parent,
          })
        }
        break
      }

      case 'abandon_active_task':
      case 'complete_active_task': {
        const abandoned = toolCall.toolName === 'abandon_active_task'
        const taskName = abandoned ? parsed?.abandoned_task : parsed?.completed_task
        if (taskName) {
          chatStore.updatePlanTask(sessionId, taskName, {
            status: abandoned ? 'FAILED' : 'COMPLETED',
          })
        }
        if (parsed?.next_task) {
          chatStore.updatePlanTask(sessionId, parsed.next_task, { status: 'IN_PROGRESS' })
        }
        if (parsed?.plan_finished) {
          chatStore.updateActivePlan(sessionId, { status: 'COMPLETED' })
        }
        break
      }
      default:
        break
    }
  }

  private handleStandardToolResult(
    event: ToolCallResultEvent,
    toolCall: ActiveToolCall,
    sessionId: string
  ): void {
    try {
      const result = JSON.parse(event.content) as { child_session_id?: string }
      const chatStore = this.getChatStore()

      if (toolCall.toolName === 'spawn_agent' && result.child_session_id) {
        chatStore.addSessionTab(result.child_session_id)
      }
    } catch (error) {
      console.error('Failed to parse standard tool result:', error)
    }
  }
}

// Export singleton instance with lazy initialization
let _aguiEventHandler: AGUIEventHandler | null = null

export function getAGUIEventHandler(): AGUIEventHandler {
  if (!_aguiEventHandler) {
    _aguiEventHandler = new AGUIEventHandler()
  }
  return _aguiEventHandler
}

/**
 * AGUI Event Types and Handlers
 * 
 * Complete TypeScript definitions for AGUI events based on the protocol
 * reference and Java event classes from agent-engine.
 */

// ============================================================================
// Base Event Types
// ============================================================================

export interface BaseAGUIEvent {
  type: string
  timestamp: number
  runId?: string
  threadId?: string
  messageId?: string
  toolCallId?: string
  stepName?: string
  rawEvent?: {
    agentId?: string
    threadId?: string
    messageId?: string
    runId?: string
    [key: string]: unknown
  }
}

// ============================================================================
// Run Events
// ============================================================================

export interface RunStartedEvent extends BaseAGUIEvent {
  type: 'RUN_STARTED'
  runId: string
  threadId: string
  parentRunId?: string
  agentId: string
}

export interface RunFinishedEvent extends BaseAGUIEvent {
  type: 'RUN_FINISHED'
  runId: string
  result?: string
  error?: string
}

export interface RunErrorEvent extends BaseAGUIEvent {
  type: 'RUN_ERROR'
  message: string
  code?: string
}

// ============================================================================
// Step Events
// ============================================================================

export interface StepStartedEvent extends BaseAGUIEvent {
  type: 'STEP_STARTED'
  runId: string
  stepName: string
}

export interface StepFinishedEvent extends BaseAGUIEvent {
  type: 'STEP_FINISHED'
  runId: string
  stepName: string
  result?: string
}

// ============================================================================
// Message Events
// ============================================================================

export interface TextMessageStartEvent extends BaseAGUIEvent {
  type: 'TEXT_MESSAGE_START'
  messageId: string
  role: 'user' | 'assistant' | 'system'
  runId: string
}

export interface TextMessageChunkEvent extends BaseAGUIEvent {
  type: 'TEXT_MESSAGE_CHUNK'
  messageId: string
  delta: string
}

export interface TextMessageEndEvent extends BaseAGUIEvent {
  type: 'TEXT_MESSAGE_END'
  messageId: string
  content?: string
}

// ============================================================================
// Tool Call Events
// ============================================================================

export interface ToolCallStartEvent extends BaseAGUIEvent {
  type: 'TOOL_CALL_START'
  toolCallId: string
  toolCallName: string
  parentMessageId?: string
  runId: string
}

export interface ToolCallArgsEvent extends BaseAGUIEvent {
  type: 'TOOL_CALL_ARGS'
  toolCallId: string
  arguments: string // JSON string fragment
  delta: string
}

export interface ToolCallEndEvent extends BaseAGUIEvent {
  type: 'TOOL_CALL_END'
  toolCallId: string
  arguments: string // Complete JSON string
}

export interface ToolCallResultEvent extends BaseAGUIEvent {
  type: 'TOOL_CALL_RESULT'
  messageId: string
  toolCallId: string
  content: string
  role?: string
}

// ============================================================================
// Reasoning Events
// ============================================================================

export interface ReasoningStartEvent extends BaseAGUIEvent {
  type: 'REASONING_START'
  messageId: string // Outer reasoning block ID
  runId: string
}

export interface ReasoningMessageStartEvent extends BaseAGUIEvent {
  type: 'REASONING_MESSAGE_START'
  messageId: string // Inner thought message ID — the wire event carries no link to its
  // outer reasoning block; the client must track "currently open reasoning block" itself.
}

export interface ReasoningMessageContentEvent extends BaseAGUIEvent {
  type: 'REASONING_MESSAGE_CONTENT'
  messageId: string // Inner thought message ID
  content?: string
  delta: string
}

export interface ReasoningMessageChunkEvent extends BaseAGUIEvent {
  type: 'REASONING_MESSAGE_CHUNK'
  messageId: string
  delta: string
  content?: string
}

export interface ReasoningMessageEndEvent extends BaseAGUIEvent {
  type: 'REASONING_MESSAGE_END'
  messageId: string // Inner thought message ID
  content: string
}

export interface ReasoningEndEvent extends BaseAGUIEvent {
  type: 'REASONING_END'
  messageId: string // Outer reasoning block ID
}

// ============================================================================
// Custom Events (HITL, Planning, etc.)
// ============================================================================

export interface CustomEvent extends BaseAGUIEvent {
  type: 'CUSTOM'
  name: string
  value?: unknown
  [key: string]: unknown
}

export interface InterruptRequestedEvent extends CustomEvent {
  name: 'interrupt_requested'
  value: {
    interruptId: string
    question: string
    originalToolCallId?: string
    options?: string[]
    allowCustomAnswer?: boolean
    timeout?: number
  }
}

export interface ResumedEvent extends CustomEvent {
  name: 'resumed'
  value: {
    interruptId: string
    accepted: boolean
    answer?: string
  }
}

export interface CorrectionEvent extends CustomEvent {
  name: 'correction'
  value: {
    correctionType?: string
    code?: string
    message?: string
    /** The violations corrected in this turn; the backend sends one message per violation. */
    messages?: string[]
  }
}

/** A message the session took into its queue while the agent was busy. */
export interface MessageReceivedEvent extends CustomEvent {
  name: 'message_received'
  value: {
    /** The id the message's own text event carries once it joins the run. */
    messageId: string
    text?: string | null
    attachments?: AttachmentFileDetails[]
    receivedAt?: number
  }
}

/** A queued message that was taken back, so it never reaches the agent. */
export interface MessageUnsentEvent extends CustomEvent {
  name: 'message_unsent'
  value: {
    messageId: string
  }
}

/** A reply a check rejected, withheld from the conversation; the model is to redo it. */
export interface RejectedResponseEvent extends CustomEvent {
  name: 'rejected_response'
  value: {
    text: string
  }
}

/** Earlier events replaced, in the model's request, by a summary of them. */
export interface CompactionEvent extends CustomEvent {
  name: 'compaction'
  value: {
    summary: string
  }
}

export interface KeepAliveEvent extends CustomEvent {
  name: 'keep_alive'
  value?: {
    timestamp?: number
  }
}

export interface AttachmentFileDetails {
  name: string
  source: string
  type: 'CLOUDSTORAGE' | 'URL' | 'LOCAL' | 'UNKNOWN'
  mimeType: string
  size: number
}

export interface AttachmentEvent extends CustomEvent {
  name: 'attachment'
  value: {
    parentMessageId: string
    fileDetails: AttachmentFileDetails
  }
}

// ============================================================================
// Union Type
// ============================================================================

/** Tokens one model call used, sent once per call as a side-band META_EVENT. */
export interface TokenUsagePayload {
  /** The model event the usage belongs to; makes a re-delivered annotation idempotent. */
  eventId: string
  /** The session whose model call it was — a child session's events arrive on its root's stream. */
  sessionId: string
  inputTokens: number
  outputTokens: number
  thinkingTokens: number
  cachedTokens: number
  totalTokens: number
}

export interface MetaEvent extends BaseAGUIEvent {
  type: 'META_EVENT'
  metaType: string
  payload: unknown
}

export const TOKEN_USAGE_META_TYPE = 'token_usage'

export type AGUIEvent =
  | RunStartedEvent
  | RunFinishedEvent
  | RunErrorEvent
  | StepStartedEvent
  | StepFinishedEvent
  | TextMessageStartEvent
  | TextMessageChunkEvent
  | TextMessageEndEvent
  | ToolCallStartEvent
  | ToolCallArgsEvent
  | ToolCallEndEvent
  | ToolCallResultEvent
  | ReasoningStartEvent
  | ReasoningMessageStartEvent
  | ReasoningMessageContentEvent
  | ReasoningMessageChunkEvent
  | ReasoningMessageEndEvent
  | ReasoningEndEvent
  | InterruptRequestedEvent
  | ResumedEvent
  | CorrectionEvent
  | AttachmentEvent
  | MessageReceivedEvent
  | MessageUnsentEvent
  | RejectedResponseEvent
  | CompactionEvent
  | KeepAliveEvent
  | CustomEvent
  | MetaEvent

// ============================================================================
// Event Parser
// ============================================================================

export function parseAGUIEvent(eventData: string): AGUIEvent | null {
  try {
    const parsed = JSON.parse(eventData)
    
    // Add timestamp if not present
    if (!parsed.timestamp) {
      parsed.timestamp = Date.now()
    }
    
    return parsed as AGUIEvent
  } catch (error) {
    console.error('Failed to parse AGUI event:', error, eventData)
    return null
  }
}

// ============================================================================
// Event Type Guards
// ============================================================================

export function isMetaEvent(event: AGUIEvent): event is MetaEvent {
  return event.type === 'META_EVENT'
}

export function isRunStartedEvent(event: AGUIEvent): event is RunStartedEvent {
  return event.type === 'RUN_STARTED'
}

export function isRunFinishedEvent(event: AGUIEvent): event is RunFinishedEvent {
  return event.type === 'RUN_FINISHED'
}

export function isTextMessageStartEvent(event: AGUIEvent): event is TextMessageStartEvent {
  return event.type === 'TEXT_MESSAGE_START'
}

export function isTextMessageChunkEvent(event: AGUIEvent): event is TextMessageChunkEvent {
  return event.type === 'TEXT_MESSAGE_CHUNK'
}

export function isTextMessageEndEvent(event: AGUIEvent): event is TextMessageEndEvent {
  return event.type === 'TEXT_MESSAGE_END'
}

export function isToolCallStartEvent(event: AGUIEvent): event is ToolCallStartEvent {
  return event.type === 'TOOL_CALL_START'
}

export function isToolCallArgsEvent(event: AGUIEvent): event is ToolCallArgsEvent {
  return event.type === 'TOOL_CALL_ARGS'
}

export function isToolCallEndEvent(event: AGUIEvent): event is ToolCallEndEvent {
  return event.type === 'TOOL_CALL_END'
}

export function isToolCallResultEvent(event: AGUIEvent): event is ToolCallResultEvent {
  return event.type === 'TOOL_CALL_RESULT'
}

export function isInterruptRequestedEvent(event: AGUIEvent): event is InterruptRequestedEvent {
  return event.type === 'CUSTOM' && (event as CustomEvent).name === 'interrupt_requested'
}

export function isResumedEvent(event: AGUIEvent): event is ResumedEvent {
  return event.type === 'CUSTOM' && (event as CustomEvent).name === 'resumed'
}

export function isAttachmentEvent(event: AGUIEvent): event is AttachmentEvent {
  return event.type === 'CUSTOM' && (event as CustomEvent).name === 'attachment'
}

export function isMessageReceivedEvent(event: AGUIEvent): event is MessageReceivedEvent {
  return event.type === 'CUSTOM' && (event as CustomEvent).name === 'message_received'
}

export function isMessageUnsentEvent(event: AGUIEvent): event is MessageUnsentEvent {
  return event.type === 'CUSTOM' && (event as CustomEvent).name === 'message_unsent'
}

export function isRejectedResponseEvent(event: AGUIEvent): event is RejectedResponseEvent {
  return event.type === 'CUSTOM' && (event as CustomEvent).name === 'rejected_response'
}

export function isCompactionEvent(event: AGUIEvent): event is CompactionEvent {
  return event.type === 'CUSTOM' && (event as CustomEvent).name === 'compaction'
}

export function isKeepAliveEvent(event: AGUIEvent): event is KeepAliveEvent {
  return event.type === 'CUSTOM' && (event as CustomEvent).name === 'keep_alive'
}

export function isReasoningStartEvent(event: AGUIEvent): event is ReasoningStartEvent {
  return event.type === 'REASONING_START'
}

export function isReasoningMessageStartEvent(event: AGUIEvent): event is ReasoningMessageStartEvent {
  return event.type === 'REASONING_MESSAGE_START'
}

export function isReasoningMessageContentEvent(event: AGUIEvent): event is ReasoningMessageContentEvent {
  return event.type === 'REASONING_MESSAGE_CONTENT'
}

export function isReasoningMessageChunkEvent(event: AGUIEvent): event is ReasoningMessageChunkEvent {
  return event.type === 'REASONING_MESSAGE_CHUNK'
}

export function isReasoningMessageEndEvent(event: AGUIEvent): event is ReasoningMessageEndEvent {
  return event.type === 'REASONING_MESSAGE_END'
}

export function isReasoningEndEvent(event: AGUIEvent): event is ReasoningEndEvent {
  return event.type === 'REASONING_END'
}

export function isRunErrorEvent(event: AGUIEvent): event is RunErrorEvent {
  return event.type === 'RUN_ERROR'
}

export function isStepStartedEvent(event: AGUIEvent): event is StepStartedEvent {
  return event.type === 'STEP_STARTED'
}

export function isStepFinishedEvent(event: AGUIEvent): event is StepFinishedEvent {
  return event.type === 'STEP_FINISHED'
}

// ============================================================================
// Planning Tool Event Helpers
// ============================================================================

export function isPlanningToolCall(toolName: string): boolean {
  const planningTools = [
    'create_plan',
    'add_task',
    'complete_active_task',
    'abandon_active_task',
  ]
  return planningTools.includes(toolName)
}

export function isStandardToolCall(toolName: string): boolean {
  const standardTools = [
    'spawn_agent',
    'send_message', 
    'await_agent',
    'web_research'
  ]
  return standardTools.includes(toolName)
}
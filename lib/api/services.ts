/**
 * API Service Functions
 * 
 * Typed service functions for interacting with the Agent Engine REST API.
 * All functions use the centralized API client with error handling and retry logic.
 */

import { apiClient, APIError, parseAPIErrorFromResponse } from './client'
import type { RequestOptions } from './client'
import {
  conversationDeletePath,
  conversationRollbackPath,
  conversationStopPath,
  conversationUnsendPath,
  withConversationAssetFallback,
  withConversationFallback,
} from './conversationPaths'

// ============================================================================
// Types
// ============================================================================

export interface Agent {
  id: string
  name: string
  displayName?: string
  avatar?: string
  description?: string
  modelId?: string
  systemPrompt?: string
  temperature?: number
  maxTokens?: number
  tools?: string[]
  createdTime?: string
  updatedTime?: string
}

export interface Session {
  id: string
  name: string
  agentId: string
  createdTime?: number
  updatedTime?: number
  state?: Record<string, unknown>
  depth?: number
  parentSessionId?: string
  rootSessionId?: string
  rootAgentId?: string
  /** The agent that spawned this session, when it was created by one. */
  spawnedByAgentId?: string
  status?: 'UNKNOWN' | 'INIT' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'FAILED'
  tokenUsage?: Record<string, number>
  memorizedUntil?: number
}

export interface Message {
  id: string
  sessionId: string
  role: 'user' | 'assistant' | 'system'
  content: string
  status: 'sending' | 'sent' | 'streaming' | 'complete' | 'error'
  timestamp: string
  metadata?: Record<string, unknown>
}

export interface InvokeRequest {
  /**
   * Client-generated user message id sent on POST /invoke and reused across retries
   * so the backend deduplicates retries of the same message.
   */
  messageId?: string;
  /**
   * The conversation thread ID. Pass the existing backend session ID when
   * continuing a session. Omit (or leave undefined) for the first message —
   * the backend will create the session and return its ID via the RUN_STARTED
   * event's threadId field.
   */
  threadId?: string;
  /**
   * File attachments previously uploaded via POST /v1/storage/upload.
   * Each is sent as a Context entry so the backend can resolve them separately
   * from the text message.
   */
  files?: FileDetails[];
  /**
   * The user's text message. May be empty when the user sends files only.
   */
  text?: string;
  options?: {
    temperature?: number
    maxTokens?: number
    stream?: boolean
  }
}

export interface PaginatedResult<T> {
  items: T[]
  hasMore: boolean
  totalElements?: number
  totalPages?: number
  number?: number
  size?: number
}

export interface Query {
  filter?: Record<string, unknown>
  sort?: { field: string; order: 'ASC' | 'DESC' }
  page?: { page: number; limit: number }
}

export interface AssetRequest {
  query?: Query
  keys?: string[]
  options?: Record<string, unknown>
}

// ============================================================================
// Agent Services
// ============================================================================

/**
 * List all agents with pagination
 */
export async function listAgents(
  query?: Query,
  options?: RequestOptions
): Promise<PaginatedResult<Agent>> {
  return apiClient.post<PaginatedResult<Agent>>(
    '/v1/catalog/list',
    {
      assetType: 'Agent',
      query: query || {}
    },
    options
  )
}

/**
 * Search agents
 */
export async function searchAgents(
  searchQuery: string,
  options?: RequestOptions
): Promise<PaginatedResult<Agent>> {
  const request: AssetRequest = {
    query: {
      filter: { name: { $regex: searchQuery, $options: 'i' } },
    },
  }
  return apiClient.post<PaginatedResult<Agent>>(
    '/v1/catalog/search',
    { assetType: 'Agent', ...request },
    options
  )
}

/**
 * Get agent by ID
 */
export async function getAgent(
  agentId: string,
  options?: RequestOptions
): Promise<Agent> {
  return apiClient.get<Agent>(`/v1/catalog/Agent/${agentId}`, options)
}

/**
 * Create a new agent
 */
export async function createAgent(
  agent: Omit<Agent, 'id' | 'createdTime' | 'updatedTime'>,
  options?: RequestOptions
): Promise<Agent> {
  return apiClient.post<Agent>('/v1/agent/', agent, options)
}

/**
 * Update an existing agent
 */
export async function updateAgent(
  agentId: string,
  agent: Partial<Agent>,
  options?: RequestOptions
): Promise<Agent> {
  return apiClient.put<Agent>(`/v1/agent/${agentId}`, agent, options)
}

/**
 * Upsert an agent (create or update)
 */
export async function upsertAgent(
  agent: Agent,
  options?: RequestOptions
): Promise<Agent> {
  return apiClient.post<Agent>('/v1/agent/upsert', agent, options)
}

/**
 * Delete an agent
 */
export async function deleteAgent(
  agentId: string,
  options?: RequestOptions
): Promise<void> {
  return apiClient.delete<void>(`/v1/agent/${agentId}`, options)
}

// ============================================================================
// Schedule Services
// ============================================================================

export interface AgentSchedule {
  id?: string
  version?: number
  agentId?: string
  sessionId?: string
  /** Quartz cron expression when it recurs; exactly one of this and `runAt` is set. */
  cronSchedule?: string
  /** Epoch milliseconds when it fires once; exactly one of this and `cronSchedule` is set. */
  runAt?: number
  /** The IANA time zone `cronSchedule` is read in; UTC when absent. */
  timeZone?: string
  /** Epoch milliseconds before which a recurring schedule does not fire. */
  startsAt?: number
  /** Epoch milliseconds after which a recurring schedule fires no more. */
  endsAt?: number
  message: string
  /** Whether every firing continues the session the first firing started. */
  singletonSession?: boolean
  createdTime?: number
  updatedTime?: number
}

/** @deprecated Use AgentSchedule. */
export type JobDefinition = AgentSchedule

/**
 * Schedule a recurring (or one-off) invocation of an agent.
 * POST /v1/agent/{agentId}/schedule
 */
export async function scheduleAgent(
  agentId: string,
  request: AgentSchedule,
  options?: RequestOptions
): Promise<AgentSchedule> {
  return apiClient.post<AgentSchedule>(`/v1/agent/${agentId}/schedule`, request, options)
}

/**
 * Replace a scheduled invocation of an agent.
 * PUT /v1/agent/{agentId}/schedule/{scheduleId}
 */
export async function updateAgentSchedule(
  agentId: string,
  scheduleId: string,
  request: AgentSchedule,
  options?: RequestOptions
): Promise<AgentSchedule> {
  return apiClient.put<AgentSchedule>(
    `/v1/agent/${agentId}/schedule/${scheduleId}`,
    request,
    options
  )
}

/**
 * List an agent's schedules through the generic resource catalog. The backend's AgentSchedule
 * asset handler scopes the result to the agent named in the query filter.
 */
export async function listAgentSchedules(
  agentId: string,
  options?: RequestOptions
): Promise<AgentSchedule[]> {
  const result = await apiClient.post<PaginatedResult<AgentSchedule>>(
    '/v1/catalog/search',
    {
      assetType: 'AgentSchedule',
      query: {
        filter: { field: 'agentId', op: 'EQ', values: [agentId] },
      },
    },
    options
  )
  return result.items
}

/**
 * Cancel a scheduled invocation of an agent.
 * DELETE /v1/agent/{agentId}/schedule/{scheduleId}
 */
export async function cancelAgentSchedule(
  agentId: string,
  scheduleId: string,
  options?: RequestOptions
): Promise<void> {
  return apiClient.delete<void>(`/v1/agent/${agentId}/schedule/${scheduleId}`, options)
}

// ============================================================================
// Session Services
// ============================================================================

/**
 * List all conversations/sessions with pagination.
 * Uses assetType `'Conversation'` and falls back once to `'AgentSession'` on 400/404.
 */
export async function listSessions(
  query?: Query,
  options?: RequestOptions
): Promise<PaginatedResult<Session>> {
  const request: AssetRequest = { query }
  return withConversationAssetFallback((assetType) =>
    apiClient.post<PaginatedResult<Session>>(
      '/v1/catalog/list',
      { assetType, ...request },
      options
    )
  )
}

/**
 * Get conversation/session by ID.
 * Uses `'Conversation'` and falls back once to `'AgentSession'` on 400/404.
 */
export async function getSession(
  sessionId: string,
  options?: RequestOptions
): Promise<Session> {
  return withConversationAssetFallback((assetType) =>
    apiClient.get<Session>(
      `/v1/catalog/${assetType}/${sessionId}`,
      options
    )
  )
}

/**
 * Delete a conversation (falls back to legacy session path on 404).
 */
export async function deleteSession(
  sessionId: string,
  options?: RequestOptions
): Promise<void> {
  return withConversationFallback(
    (generation) => conversationDeletePath(sessionId, generation),
    (path) => apiClient.delete<void>(path, options)
  )
}

/**
 * Roll back a conversation to before the given run (falls back to legacy session path on 404).
 */
export async function rollbackSession(
  sessionId: string,
  runId: string,
  options?: RequestOptions
): Promise<void> {
  return withConversationFallback(
    (generation) => conversationRollbackPath(sessionId, runId, generation),
    (path) => apiClient.post<void>(path, undefined, options)
  )
}

/**
 * Take back a queued message that has not joined a run yet.
 * DELETE /v1/conversation/{conversationId}/messages/{messageId}
 *
 * The backend answers 204 when it took the message back, and 409 when the message has already
 * joined a run (or is unknown), which the caller should surface as "too late to unsend".
 */
export async function unsendMessage(
  sessionId: string,
  messageId: string,
  options?: RequestOptions
): Promise<void> {
  return withConversationFallback(
    (generation) => conversationUnsendPath(sessionId, messageId, generation),
    (path) => apiClient.delete<void>(path, options)
  )
}

/**
 * Ask the backend to stop the current run after its active step finishes.
 * POST /v1/conversation/{conversationId}/stop (no legacy fallback).
 */
export async function stopConversation(
  sessionId: string,
  options?: RequestOptions
): Promise<void> {
  return apiClient.post<void>(conversationStopPath(sessionId), undefined, options)
}

// ============================================================================
// Message/Invocation Services
// ============================================================================

export interface FileDetails {
  name: string
  source: string
  /** One of the backend's FileDetails.StorageType values. */
  type: 'CLOUDSTORAGE' | 'URL' | 'LOCAL' | 'UNKNOWN'
  mimeType: string
  size: number
}

/**
 * Uploads a file as a raw byte stream to cloud storage.
 * Returns the stored FileDetails (name, source, type, mimeType, size).
 */
export async function uploadToStorage(file: File): Promise<FileDetails> {
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'

  const response = await fetch(
    `${baseUrl}/v1/storage/upload?name=${encodeURIComponent(file.name)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'Content-Length': String(file.size),
      },
      body: file,
      credentials: 'include',
    }
  )

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`Storage upload failed: HTTP ${response.status}${text ? ` — ${text}` : ''}`)
  }

  return response.json()
}

export interface InvokeStreamCallbacks {
  /**
   * Called as soon as the response headers arrive with the id the backend assigned to this turn's
   * user message (`X-Message-Id`). Use it to rename the optimistic local message to the id the
   * echoed TEXT_MESSAGE_* events will carry, so the two match by id instead of by content.
   */
  onMessageId?: (messageId: string) => void
  /** Called as soon as RUN_STARTED arrives — use this to migrate the temp session ID. */
  onSessionId: (sessionId: string) => void
  /** Called for every raw SSE event string in sequence. */
  onEvent: (rawData: string, sessionId: string) => void
  onError?: (error: Error) => void
  /**
   * When true (queued follow-up while another stream is already open for this conversation),
   * read `X-Message-Id` from the response headers and immediately cancel the response body
   * instead of consuming/applying a second SSE stream.
   */
  headerOnly?: boolean
}

/**
 * Invoke an agent and stream the resulting AG-UI events.
 *
 * POST /v1/agent/{agentId}/invoke returns an SSE stream directly (live-only).
 * The request body follows the AG-UI RunAgentInput spec:
 *   - threadId   = existing session ID, or a temporary client ID for new sessions
 *   - runId      = fresh UUID for this specific invocation
 *   - messages   = [{ id, role: "user", content: text }] when text is provided
 *   - context    = [{ description, value: JSON(FileDetails) }] per file attachment
 *
 * The real sessionId is extracted from the first RUN_STARTED event's threadId
 * and delivered via onSessionId before any onEvent calls are made, so callers
 * can migrate temp sessions before processing events.
 */
/** Thrown when POST /invoke completes without X-Message-Id or any SSE events (safe to retry). */
export class InvokeIncompleteError extends Error {
  public readonly accepted = false

  constructor(message: string) {
    super(message)
    this.name = 'InvokeIncompleteError'
  }
}

export async function invokeAgentStream(
  agentId: string,
  request: InvokeRequest,
  callbacks: InvokeStreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const { createAGUIStream } = await import('@/lib/sse/streaming')
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'

  // Build messages[] — only include a UserMessage when there is text.
  const messages: Array<{ id: string; role: 'user'; content: string }> = []
  if (request.text?.trim()) {
    messages.push({
      id: request.messageId || crypto.randomUUID(),
      role: 'user',
      content: request.text.trim(),
    })
  }

  // Build context[] — one entry per file attachment.
  const context: Array<{ description: string; value: string }> =
    (request.files ?? []).map((fd) => ({
      description: fd.name,
      value: JSON.stringify(fd),
    }))

  const body: Record<string, unknown> = {
    messages,
    context,
  }
  if (request.threadId) body.threadId = request.threadId

  let receivedAcceptedSignal = false

  try {
    const response = await fetch(`${baseUrl}/v1/agent/${agentId}/invoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
      credentials: 'include',
    })

    if (!response.ok) {
      throw await parseAPIErrorFromResponse(response)
    }

    // The backend echoes this turn's user message with an id it chose (the last user message
    // id we sent, or one it generated), published in a response header. Reading it before the
    // body lets the caller adopt that id for its optimistic message up front.
    const messageId = response.headers.get('X-Message-Id')
    if (messageId) {
      receivedAcceptedSignal = true
      callbacks.onMessageId?.(messageId)
    }

    if (callbacks.headerOnly) {
      await response.body?.cancel().catch(() => {})
      if (!receivedAcceptedSignal) {
        throw new InvokeIncompleteError('Invoke response ended before X-Message-Id arrived')
      }
      return
    }

    if (!response.body) {
      if (!receivedAcceptedSignal) {
        throw new InvokeIncompleteError('Invoke failed: empty response body before any event')
      }
      return
    }

    const stream = await createAGUIStream(response.body)
    let resolvedSessionId: string | null = null

    for await (const update of stream) {
      if (update.done) break
      if (update.error) {
        const streamErr =
          update.error instanceof Error ? update.error : new Error(String(update.error))
        if (!receivedAcceptedSignal) {
          throw streamErr
        }
        callbacks.onError?.(streamErr)
        break
      }

      const event = update.event
      if (!event) continue
      receivedAcceptedSignal = true

      // Extract session ID from the first RUN_STARTED event before forwarding it.
      if (event.type === 'RUN_STARTED' && event.threadId && !resolvedSessionId) {
        resolvedSessionId = event.threadId as string
        callbacks.onSessionId(resolvedSessionId)
      }

      const sid = resolvedSessionId ?? (request.threadId ?? '')
      callbacks.onEvent(JSON.stringify(event), sid)
    }

    if (!receivedAcceptedSignal && !signal?.aborted) {
      throw new InvokeIncompleteError(
        'Invoke response ended before X-Message-Id or any event arrived'
      )
    }
  } catch (err) {
    // A deliberate cancellation (caller aborted `signal`, e.g. navigating away or starting a
    // new chat mid-send) surfaces here as an AbortError from either `fetch` itself or the
    // stream reader it feeds. That's an intentional stop, not a failure — swallow it instead
    // of routing it through onError, which would otherwise add a spurious message
    // to a session the caller has already abandoned.
    if (signal?.aborted) return
    if (err instanceof APIError) {
      throw err
    }
    if (err && typeof err === 'object' && !('accepted' in err)) {
      ;(err as { accepted?: boolean }).accepted = receivedAcceptedSignal
    }
    throw err
  }
}

// ============================================================================
// Model Services
// ============================================================================

export interface Model {
  id: string
  name: string
  provider: string
  endpoint?: string
  apiKey?: string
  parameters?: Record<string, unknown>
}

/**
 * Get model by ID
 */
export async function getModel(
  modelId: string,
  options?: RequestOptions
): Promise<Model> {
  return apiClient.get<Model>(`/v1/model/${modelId}`, options)
}

/**
 * Create a new model
 */
export async function createModel(
  model: Omit<Model, 'id'>,
  options?: RequestOptions
): Promise<Model> {
  return apiClient.post<Model>('/v1/model/', model, options)
}

/**
 * Update an existing model
 */
export async function updateModel(
  modelId: string,
  model: Partial<Model>,
  options?: RequestOptions
): Promise<Model> {
  return apiClient.put<Model>(`/v1/model/${modelId}`, model, options)
}

/**
 * Delete a model
 */
export async function deleteModel(
  modelId: string,
  options?: RequestOptions
): Promise<void> {
  return apiClient.delete<void>(`/v1/model/${modelId}`, options)
}

// ============================================================================
// Schema Services
// ============================================================================

/**
 * Get agent name by ID (cached lookup)
 * Uses the catalog list API to fetch agent details
 */
const agentNameCache = new Map<string, string>()

/**
 * Generate a human-readable name from an agent ID
 * Converts snake_case to Title Case
 */
function generateFallbackAgentName(agentId: string): string {
  return agentId
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export async function getAgentName(agentId: string): Promise<string> {
  // Check cache first
  if (agentNameCache.has(agentId)) {
    return agentNameCache.get(agentId)!
  }
  
  try {
    // Use the catalog API to get the agent by ID
    const agent = await getAgent(agentId)
    
    // If API returns a valid name (not "Unknown Agent"), use it
    if (agent?.name && agent.name !== 'Unknown Agent') {
      agentNameCache.set(agentId, agent.name)
      return agent.name
    }
    
    // Otherwise, generate a human-readable fallback from the agent ID
    const fallbackName = generateFallbackAgentName(agentId)
    agentNameCache.set(agentId, fallbackName)
    return fallbackName
  } catch (error) {
    console.warn(`Failed to lookup agent name for ${agentId}:`, error)
    // Generate human-readable fallback name from agent ID
    const fallbackName = generateFallbackAgentName(agentId)
    agentNameCache.set(agentId, fallbackName)
    return fallbackName
  }
}

/**
 * Get JSON schema for an asset type
 */
export async function getSchema(
  assetType: string,
  mode?: 'create' | 'update',
  options?: RequestOptions
): Promise<Record<string, unknown>> {
  const params = mode ? `?mode=${mode}` : ''
  return apiClient.get<Record<string, unknown>>(
    `/schemas/${assetType}${params}`,
    options
  )
}
/**
 * Conversation API URL Builders & Generation Fallback
 *
 * The December 23 backend rewrite moved `/v1/session/{id}/...` endpoints to
 * `/v1/conversation/{id}/...` and added `/stop`. While the previous backend may
 * still be live, non-stop calls that receive HTTP 404 retry once against
 * `/v1/session/{id}/...` and remember the working generation for the session.
 */

import { APIError } from './client'

export type ConversationApiGeneration = 'conversation' | 'session'
export type ConversationAssetType = 'Conversation' | 'AgentSession'

let apiGeneration: ConversationApiGeneration = 'conversation'
let catalogAssetType: ConversationAssetType = 'Conversation'
let stopEndpointSupported = true

export function getConversationApiGeneration(): ConversationApiGeneration {
  return apiGeneration
}

export function setConversationApiGeneration(gen: ConversationApiGeneration): void {
  apiGeneration = gen
}

export function getConversationAssetType(): ConversationAssetType {
  return catalogAssetType
}

export function setConversationAssetType(assetType: ConversationAssetType): void {
  catalogAssetType = assetType
}

export function isConversationStopSupported(): boolean {
  return stopEndpointSupported
}

export function markConversationStopUnsupported(): void {
  stopEndpointSupported = false
}

export function resetConversationApiGeneration(): void {
  apiGeneration = 'conversation'
  catalogAssetType = 'Conversation'
  stopEndpointSupported = true
}

function getBasePrefix(generation: ConversationApiGeneration): string {
  return generation === 'session' ? '/v1/session' : '/v1/conversation'
}

export function conversationStreamPath(
  id: string,
  options?: { liveOnly?: boolean },
  generation: ConversationApiGeneration = apiGeneration
): string {
  const base = `${getBasePrefix(generation)}/${encodeURIComponent(id)}/stream`
  return options?.liveOnly ? `${base}?liveOnly=true` : base
}

export function conversationResumePath(
  id: string,
  options?: { childSessionId?: string },
  generation: ConversationApiGeneration = apiGeneration
): string {
  const base = `${getBasePrefix(generation)}/${encodeURIComponent(id)}/resume`
  if (options?.childSessionId) {
    return `${base}?sessionId=${encodeURIComponent(options.childSessionId)}`
  }
  return base
}

export function conversationUnsendPath(
  id: string,
  messageId: string,
  generation: ConversationApiGeneration = apiGeneration
): string {
  return `${getBasePrefix(generation)}/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}`
}

export function conversationRollbackPath(
  id: string,
  runId: string,
  generation: ConversationApiGeneration = apiGeneration
): string {
  return `${getBasePrefix(generation)}/${encodeURIComponent(id)}/rollback?runId=${encodeURIComponent(runId)}`
}

export function conversationDeletePath(
  id: string,
  generation: ConversationApiGeneration = apiGeneration
): string {
  return `${getBasePrefix(generation)}/${encodeURIComponent(id)}`
}

export function conversationStopPath(id: string): string {
  return `/v1/conversation/${encodeURIComponent(id)}/stop`
}

function getErrorStatus(err: unknown): number | undefined {
  if (err instanceof APIError) return err.status
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const status = (err as { status?: unknown }).status
    return typeof status === 'number' ? status : undefined
  }
  return undefined
}

function isNotFoundError(err: unknown): boolean {
  return getErrorStatus(err) === 404
}

function isUnknownAssetTypeError(err: unknown): boolean {
  const status = getErrorStatus(err)
  return status === 400 || status === 404
}

/**
 * Runs a catalog request (`list`/`get`) targeting `'Conversation'` first and falling back
 * once to `'AgentSession'` on HTTP 400/404 when running against the legacy backend.
 */
export async function withConversationAssetFallback<T>(
  execute: (assetType: ConversationAssetType) => Promise<T>
): Promise<T> {
  const initialAssetType = catalogAssetType
  try {
    return await execute(initialAssetType)
  } catch (err) {
    if (initialAssetType !== 'Conversation' || !isUnknownAssetTypeError(err)) {
      throw err
    }

    try {
      const result = await execute('AgentSession')
      catalogAssetType = 'AgentSession'
      return result
    } catch (fallbackErr) {
      if (!isUnknownAssetTypeError(fallbackErr)) {
        catalogAssetType = 'AgentSession'
      }
      throw fallbackErr
    }
  }
}

/**
 * Runs an API-client request built from a conversation path, falling back once
 * from `/v1/conversation/...` to `/v1/session/...` on HTTP 404 (never on 409/etc.).
 * Remembers `'session'` when the legacy path exists (i.e. doesn't also 404).
 */
export async function withConversationFallback<T>(
  buildPath: (generation: ConversationApiGeneration) => string,
  execute: (path: string) => Promise<T>
): Promise<T> {
  const initialGeneration = apiGeneration
  try {
    return await execute(buildPath(initialGeneration))
  } catch (err) {
    if (initialGeneration !== 'conversation' || !isNotFoundError(err)) {
      throw err
    }

    try {
      const result = await execute(buildPath('session'))
      apiGeneration = 'session'
      return result
    } catch (fallbackErr) {
      if (!isNotFoundError(fallbackErr)) {
        apiGeneration = 'session'
      }
      throw fallbackErr
    }
  }
}

/**
 * Fetch wrapper with the same one-shot 404 fallback from `/v1/conversation/...`
 * to `/v1/session/...` for callers using native `fetch` (streams, resume, etc.).
 */
export async function fetchWithConversationFallback(
  buildUrl: (generation: ConversationApiGeneration) => string,
  init?: RequestInit
): Promise<{ response: Response; url: string }> {
  const initialGeneration = apiGeneration
  const initialUrl = buildUrl(initialGeneration)
  const response = await fetch(initialUrl, init)

  if (initialGeneration === 'conversation' && response.status === 404) {
    await response.body?.cancel().catch(() => {})
    const fallbackUrl = buildUrl('session')
    const fallbackResponse = await fetch(fallbackUrl, init)
    if (fallbackResponse.status !== 404) {
      apiGeneration = 'session'
    }
    return { response: fallbackResponse, url: fallbackUrl }
  }

  return { response, url: initialUrl }
}

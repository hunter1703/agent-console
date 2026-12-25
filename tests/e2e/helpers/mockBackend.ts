import type { Page, Route } from '@playwright/test'

export interface MockConversationRecord {
  id: string
  name: string
  agentId: string
  createdTime: string
  updatedTime: string
}

export interface MockAgentRecord {
  id: string
  name: string
  description: string
  createdTime: string
  updatedTime: string
}

export type AguiFixtureEvent = Record<string, unknown>

export function buildSseBody(events: AguiFixtureEvent[]): string {
  return events
    .map((event) => `data: ${JSON.stringify({ timestamp: Date.now(), ...event })}\n\n`)
    .join('')
}

export function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const DEFAULT_AGENT: MockAgentRecord = {
  id: 'social',
  name: 'Social Media Manager',
  description: 'Plans posts and festive campaigns for your shop.',
  createdTime: '2026-12-20T09:00:00Z',
  updatedTime: '2026-12-24T09:00:00Z',
}

const CORS_ORIGIN = 'http://localhost:3000'

export function corsHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': CORS_ORIGIN,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Expose-Headers': 'X-Message-Id',
    ...extra,
  }
}

export interface MockBackendOptions {
  roleIds?: string[]
  userName?: string
  agents?: MockAgentRecord[]
  conversations?: MockConversationRecord[]
  legacyBackend?: boolean
  onInvoke?: (args: {
    agentId: string
    body: Record<string, unknown>
    callIndex: number
    route: Route
  }) => Promise<void> | void
  onStream?: (args: {
    conversationId: string
    url: string
    isLegacy: boolean
    route: Route
  }) => Promise<void> | void
  onStop?: (args: {
    conversationId: string
    isLegacy: boolean
    route: Route
  }) => Promise<void> | void
  onUnsend?: (args: {
    conversationId: string
    messageId: string
    isLegacy: boolean
    route: Route
  }) => Promise<void> | void
  onRollback?: (args: {
    conversationId: string
    runId: string | null
    isLegacy: boolean
    route: Route
  }) => Promise<void> | void
  onSchema?: (args: {
    assetType: string
    mode: string | null
    route: Route
  }) => Promise<void> | void
  onCreateModel?: (args: {
    body: Record<string, unknown>
    route: Route
  }) => Promise<void> | void
}

export async function fulfillJson(route: Route, status: number, data: unknown) {
  await route.fulfill({
    status,
    headers: corsHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  })
}

export async function fulfillSse(
  route: Route,
  events: AguiFixtureEvent[],
  headers?: Record<string, string>
) {
  await route.fulfill({
    status: 200,
    headers: corsHeaders({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      ...headers,
    }),
    body: buildSseBody(events),
  })
}

export async function setupMockBackend(page: Page, options: MockBackendOptions = {}) {
  const agents = options.agents ?? [DEFAULT_AGENT]
  const conversations = [...(options.conversations ?? [])]
  const legacyBackend = Boolean(options.legacyBackend)
  let invokeCallIndex = 0
  const calls = {
    catalogLists: [] as Array<Record<string, unknown>>,
    invokes: [] as Array<{ agentId: string; body: Record<string, unknown> }>,
    streams: [] as string[],
    stops: [] as string[],
    unsends: [] as Array<{ conversationId: string; messageId: string; url: string }>,
    rollbacks: [] as Array<{ conversationId: string; runId: string | null; url: string }>,
  }

  await page.route('**/v1/**', async (route) => {
    const request = route.request()
    const method = request.method().toUpperCase()
    const url = request.url()
    const parsedUrl = new URL(url)
    const path = parsedUrl.pathname

    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders() })
      return
    }

    // Auth
    if (path === '/v1/auth/me') {
      await fulfillJson(route, 200, {
        user: {
          id: 'user-shop-1',
          displayName: options.userName ?? 'Megh',
          email: 'megh@shop.test',
        },
        roleIds: options.roleIds ?? ['user'],
      })
      return
    }

    // Catalog list / search
    if (path === '/v1/catalog/list' || path === '/v1/catalog/search') {
      let body: Record<string, unknown> = {}
      try {
        body = (request.postDataJSON() as Record<string, unknown>) ?? {}
      } catch {
        body = {}
      }
      calls.catalogLists.push(body)

      const assetType = String(body.assetType ?? '')
      if (assetType === 'Agent') {
        await fulfillJson(route, 200, {
          items: agents,
          totalCount: agents.length,
          pageSize: 50,
          pageNumber: 0,
          hasMore: false,
        })
        return
      }

      if (assetType === 'Conversation') {
        if (legacyBackend) {
          await fulfillJson(route, 404, {
            code: '404',
            message: 'Unknown assetType Conversation',
          })
          return
        }
        await fulfillJson(route, 200, {
          items: conversations,
          totalCount: conversations.length,
          pageSize: 50,
          pageNumber: 0,
          hasMore: false,
        })
        return
      }

      if (assetType === 'AgentSession') {
        await fulfillJson(route, 200, {
          items: conversations,
          totalCount: conversations.length,
          pageSize: 50,
          pageNumber: 0,
          hasMore: false,
        })
        return
      }

      await fulfillJson(route, 200, {
        items: [],
        totalCount: 0,
        pageSize: 50,
        pageNumber: 0,
        hasMore: false,
      })
      return
    }

    // Catalog single asset lookups and mutations
    if (path.startsWith('/v1/catalog/Agent/')) {
      const agentId = decodeURIComponent(path.replace('/v1/catalog/Agent/', ''))
      if (method === 'DELETE') {
        const idx = agents.findIndex((a) => a.id === agentId)
        if (idx >= 0) agents.splice(idx, 1)
        await route.fulfill({ status: 204, headers: corsHeaders() })
        return
      }
      const agent = agents.find((a) => a.id === agentId) ?? agents[0]
      if (!agent) {
        await fulfillJson(route, 404, { code: '404', message: 'Agent not found' })
        return
      }
      await fulfillJson(route, 200, agent)
      return
    }

    if (path.startsWith('/v1/catalog/Conversation/') || path.startsWith('/v1/catalog/AgentSession/')) {
      const isNewAssetType = path.startsWith('/v1/catalog/Conversation/')
      if (isNewAssetType && legacyBackend) {
        await fulfillJson(route, 404, { code: '404', message: 'Unknown assetType Conversation' })
        return
      }
      const id = decodeURIComponent(
        path.replace('/v1/catalog/Conversation/', '').replace('/v1/catalog/AgentSession/', '')
      )
      const conv = conversations.find((c) => c.id === id)
      if (!conv) {
        if (id === 'missing-conv') {
          await fulfillJson(route, 404, { code: '404', message: 'Not found' })
          return
        }
        await fulfillJson(route, 200, {
          id,
          name: 'Untitled Conversation',
          agentId: agents[0]?.id ?? 'social',
          createdTime: '2026-12-24T10:00:00Z',
          updatedTime: '2026-12-24T10:00:00Z',
        })
        return
      }
      await fulfillJson(route, 200, conv)
      return
    }

    // Invoke agent (SSE)
    const invokeMatch = path.match(/^\/v1\/agent\/([^/]+)\/invoke$/)
    if (invokeMatch && method === 'POST') {
      invokeCallIndex += 1
      const agentId = decodeURIComponent(invokeMatch[1])
      let body: Record<string, unknown> = {}
      try {
        body = (request.postDataJSON() as Record<string, unknown>) ?? {}
      } catch {
        body = {}
      }
      calls.invokes.push({ agentId, body })

      if (options.onInvoke) {
        await options.onInvoke({ agentId, body, callIndex: invokeCallIndex, route })
        return
      }

      const convId = (body.threadId as string) || 'conv-mock-1'
      if (!conversations.some((c) => c.id === convId)) {
        conversations.unshift({
          id: convId,
          name: 'Untitled Conversation',
          agentId,
          createdTime: '2026-12-24T10:00:00Z',
          updatedTime: '2026-12-24T10:00:00Z',
        })
      }

      const runId = `run-${invokeCallIndex}`
      const msgHex = String(invokeCallIndex).padStart(8, '0')
      const userMsgId = `u-msg-${invokeCallIndex}`
      const assistantMsgId = `msg-${msgHex}-a1b2c3d4-1`
      await fulfillSse(
        route,
        [
          { type: 'RUN_STARTED', runId, threadId: convId, rawEvent: { author: agentId } },
          { type: 'TEXT_MESSAGE_START', messageId: userMsgId, role: 'user', runId },
          { type: 'TEXT_MESSAGE_END', messageId: userMsgId, content: '', runId },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: assistantMsgId,
            role: 'assistant',
            runId,
            rawEvent: { author: agentId },
          },
          {
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: assistantMsgId,
            delta: `Mock answer #${invokeCallIndex}`,
            rawEvent: { author: agentId },
          },
          {
            type: 'TEXT_MESSAGE_END',
            messageId: assistantMsgId,
            rawEvent: { author: agentId },
          },
          { type: 'RUN_FINISHED', runId, rawEvent: { author: agentId } },
        ],
        { 'X-Message-Id': userMsgId }
      )
      return
    }

    // Stream (new /v1/conversation/{id}/stream and legacy /v1/session/{id}/stream)
    const streamMatch = path.match(/^\/v1\/(conversation|session)\/([^/]+)\/stream$/)
    if (streamMatch && method === 'GET') {
      const kind = streamMatch[1]
      const conversationId = decodeURIComponent(streamMatch[2])
      calls.streams.push(url)

      if (kind === 'conversation' && legacyBackend) {
        await fulfillJson(route, 404, { code: '404', message: 'Not found' })
        return
      }

      if (options.onStream) {
        await options.onStream({
          conversationId,
          url,
          isLegacy: kind === 'session',
          route,
        })
        return
      }

      await fulfillSse(route, [])
      return
    }

    // Stop conversation
    const stopMatch = path.match(/^\/v1\/(conversation|session)\/([^/]+)\/stop$/)
    if (stopMatch && method === 'POST') {
      const kind = stopMatch[1]
      const conversationId = decodeURIComponent(stopMatch[2])
      calls.stops.push(url)

      if (legacyBackend) {
        await fulfillJson(route, 404, { code: '404', message: 'Not supported' })
        return
      }

      if (options.onStop) {
        await options.onStop({ conversationId, isLegacy: kind === 'session', route })
        return
      }

      await route.fulfill({ status: 204, headers: corsHeaders() })
      return
    }

    // Unsend queued message
    const unsendMatch = path.match(/^\/v1\/(conversation|session)\/([^/]+)\/messages\/([^/]+)$/)
    if (unsendMatch && method === 'DELETE') {
      const kind = unsendMatch[1]
      const conversationId = decodeURIComponent(unsendMatch[2])
      const messageId = decodeURIComponent(unsendMatch[3])
      calls.unsends.push({ conversationId, messageId, url })

      if (kind === 'conversation' && legacyBackend) {
        await fulfillJson(route, 404, { code: '404', message: 'Not found' })
        return
      }

      if (options.onUnsend) {
        await options.onUnsend({
          conversationId,
          messageId,
          isLegacy: kind === 'session',
          route,
        })
        return
      }

      await route.fulfill({ status: 204, headers: corsHeaders() })
      return
    }

    // Resume interrupt
    const resumeMatch = path.match(/^\/v1\/(conversation|session)\/([^/]+)\/resume$/)
    if (resumeMatch && method === 'POST') {
      const kind = resumeMatch[1]
      if (kind === 'conversation' && legacyBackend) {
        await fulfillJson(route, 404, { code: '404', message: 'Not found' })
        return
      }
      await route.fulfill({ status: 202, headers: corsHeaders() })
      return
    }

    // Rollback
    const rollbackMatch = path.match(/^\/v1\/(conversation|session)\/([^/]+)\/rollback$/)
    if (rollbackMatch && method === 'POST') {
      const kind = rollbackMatch[1]
      const conversationId = decodeURIComponent(rollbackMatch[2])
      const runId = parsedUrl.searchParams.get('runId')
      calls.rollbacks.push({ conversationId, runId, url })

      if (kind === 'conversation' && legacyBackend) {
        await fulfillJson(route, 404, { code: '404', message: 'Not found' })
        return
      }

      if (options.onRollback) {
        await options.onRollback({
          conversationId,
          runId,
          isLegacy: kind === 'session',
          route,
        })
        return
      }

      await route.fulfill({ status: 204, headers: corsHeaders() })
      return
    }

    // Delete conversation
    const deleteMatch = path.match(/^\/v1\/(conversation|session)\/([^/]+)$/)
    if (deleteMatch && method === 'DELETE') {
      const kind = deleteMatch[1]
      const conversationId = decodeURIComponent(deleteMatch[2])
      if (kind === 'conversation' && legacyBackend) {
        await fulfillJson(route, 404, { code: '404', message: 'Not found' })
        return
      }
      const idx = conversations.findIndex((c) => c.id === conversationId)
      if (idx >= 0) conversations.splice(idx, 1)
      await route.fulfill({ status: 204, headers: corsHeaders() })
      return
    }

    // Schemas lookup
    const schemaMatch = path.match(/^\/v1\/schemas\/([^/]+)$/)
    if (schemaMatch && method === 'GET') {
      const assetType = decodeURIComponent(schemaMatch[1])
      const mode = parsedUrl.searchParams.get('mode')
      if (options.onSchema) {
        await options.onSchema({ assetType, mode, route })
        return
      }
    }

    // Create Model
    if ((path === '/v1/model/' || path === '/v1/model') && method === 'POST') {
      let body: Record<string, unknown> = {}
      try {
        body = (request.postDataJSON() as Record<string, unknown>) ?? {}
      } catch {
        body = {}
      }
      if (options.onCreateModel) {
        await options.onCreateModel({ body, route })
        return
      }
    }

    // Fallback for any unhandled /v1/ calls
    await fulfillJson(route, 200, {})
  })

  return { calls, conversations, agents }
}

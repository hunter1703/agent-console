/**
 * Refresh API Client
 *
 * POST /v1/refresh?key=<cache name>:<key> drops the entries of an allowlisted cache whose key
 * starts with the given key, on every node. The backend rejects a cache name it does not allow.
 */

import { apiClient } from './client'
import type { RequestOptions } from './client'

/**
 * The cache names the backend allows to be refreshed. A refresh key is `<cache name>:<key>`.
 */
export const REFRESHABLE_CACHES = {
  /** An MCP connection's tools, keyed by its connection id. */
  mcpTools: 'MCP_TOOLS_CACHE',
  /** Agent configs, keyed by agent id. */
  agents: 'AGENT_CACHE',
  /** Model configs, keyed by model id. */
  models: 'model-cache',
} as const

export type RefreshableCache = (typeof REFRESHABLE_CACHES)[keyof typeof REFRESHABLE_CACHES]

/**
 * Drop the entries of a refreshable cache whose key starts with `key`.
 */
export async function refreshCache(
  cache: RefreshableCache,
  key: string,
  options?: RequestOptions
): Promise<void> {
  await apiClient.post<void>(
    `/v1/refresh?key=${encodeURIComponent(`${cache}:${key}`)}`,
    undefined,
    options
  )
}

import { apiClient } from './client'
import type { InterruptRequest } from '@/types/interrupt'

export const ENABLE_APPROVALS_API = process.env.NEXT_PUBLIC_ENABLE_APPROVALS_API === 'true'

export interface PendingApprovalItem extends InterruptRequest {
  sessionName?: string
  agentName?: string
  linkedToolName?: string
}

interface ApprovalsApiResponse {
  items: PendingApprovalItem[]
}

/**
 * Fetches pending approvals across all sessions when the backend approvals endpoint
 * is enabled via `NEXT_PUBLIC_ENABLE_APPROVALS_API=true`. Returns an empty list
 * when the flag is off so client-side SSE interrupts remain the source of truth.
 */
export async function listPendingApprovals(): Promise<PendingApprovalItem[]> {
  if (!ENABLE_APPROVALS_API) {
    return []
  }

  const res = await apiClient.get<ApprovalsApiResponse>('/v1/approvals?status=pending')
  return Array.isArray(res?.items) ? res.items : []
}

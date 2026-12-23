/**
 * Interrupt API Integration
 *
 * All interrupt responses are sent as a single AG-UI Resume payload to the
 * conversation resume endpoint (with `?sessionId={childSessionId}` when a helper
 * assistant's child session raised the pause).
 *
 * Resume shape:
 *   {
 *     interruptId: string,        // the interrupt ID
 *     status: "RESOLVED" | "CANCELLED",
 *     payload: {                  // present when status = "RESOLVED"
 *       accepted?: boolean,       // DECISION: true = Approve, false = Decline
 *       answer?: string,          // TEXT: the user's answer, a chosen option or typed text
 *     }
 *   }
 *
 * Kind-specific rules:
 *   TEXT kind (a question the agent asked):
 *     - status = "RESOLVED", payload.answer = the chosen option or the user's text
 *
 *   DECISION kind (the runtime asks to approve an action, yes/no):
 *     - status = "RESOLVED", payload.accepted = true | false
 *
 * Resolution rule:
 *   Resolve the widget only when the backend returns 2xx (202 Accepted).
 *   Any other status code = do not resolve, show error.
 */

import type { InterruptType } from '@/types/interrupt'
import {
  conversationResumePath,
  fetchWithConversationFallback,
} from './conversationPaths'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'

export type InterruptKind = InterruptType // 'DECISION' | 'TEXT'

export interface InterruptPayload {
  kind: InterruptKind
  /** For TEXT: the user's answer, a chosen option or typed text */
  answer?: string
  /** For DECISION: true = Approve, false = Decline */
  approved?: boolean
}

/**
 * Resume a paused conversation run after an approval decision or text answer.
 * Sends `?sessionId={childSessionId}` when the pause belongs to a helper assistant.
 * Resolves on 2xx (e.g. 202 Accepted); throws on non-2xx.
 */
export async function submitInterruptResponse(
  sessionId: string,
  interruptId: string,
  payload: InterruptPayload,
  childSessionId?: string,
): Promise<void> {
  const resumePayload: Record<string, unknown> = {}

  if (payload.kind === 'TEXT') {
    resumePayload.answer = payload.answer
  } else {
    resumePayload.accepted = payload.approved
  }

  const body = {
    interruptId: interruptId,
    status: 'RESOLVED',
    payload: resumePayload,
  }

  const resolvedChildSessionId =
    childSessionId && childSessionId !== sessionId ? childSessionId : undefined

  const { response } = await fetchWithConversationFallback(
    (generation) =>
      `${API_BASE_URL}${conversationResumePath(
        sessionId,
        { childSessionId: resolvedChildSessionId },
        generation,
      )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'include',
    },
  )

  if (!response.ok) {
    const errorText = await response.text().catch(() => '')
    throw new Error(
      `Interrupt response failed: HTTP ${response.status}${errorText ? ` — ${errorText}` : ''}`,
    )
  }
  // 2xx → success, widget can be resolved by caller
}

export const resumeInterrupt = submitInterruptResponse

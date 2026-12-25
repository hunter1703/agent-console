'use client'

import { AlertTriangle, RotateCcw } from 'lucide-react'
import type { Message as ApiMessage } from '@/lib/api/types'
import { useAuthStore } from '@/lib/store/auth'
import type { StreamingMessage, TimelineItem } from '@/lib/store/chat'
import { cleanMessageContent } from '@/lib/utils'
import { cn } from '@/lib/utils/cn'
import { isAdminUser } from '@/lib/utils/roles'

export interface FailedReplyCardProps {
  onRetry: () => void
  onStartNewChat?: () => void
  errorMessage?: string
  isRetrying?: boolean
  className?: string
}

/**
 * Determines whether the chat timeline ended without an assistant reply due to
 * a root RUN_ERROR, a closed/errored stream with no reply (when not paused for approval),
 * or a legacy FAILED/ERROR session status.
 */
export function shouldShowFailedReplyCard({
  lastRunFailed,
  userStoppedRun,
  hasPendingInterrupt = false,
  isReconnecting = false,
  sessionStatus,
  connectionStatus,
  isStreaming,
  isSending = false,
  timeline,
  messageById,
  streamingMessages,
}: {
  lastRunFailed?: boolean
  userStoppedRun?: boolean
  hasPendingInterrupt?: boolean
  isReconnecting?: boolean
  sessionStatus?: string
  connectionStatus?: string
  isStreaming: boolean
  isSending?: boolean
  timeline: TimelineItem[]
  messageById: Map<string, ApiMessage>
  streamingMessages: Record<string, StreamingMessage>
}): boolean {
  if (isStreaming || isSending || isReconnecting || userStoppedRun || hasPendingInterrupt) {
    return false
  }

  const normalizedStatus = (sessionStatus || '').toUpperCase()
  if (normalizedStatus === 'RUNNING' || normalizedStatus === 'INIT') {
    return false
  }

  let lastUserIndex = -1
  for (let i = timeline.length - 1; i >= 0; i--) {
    if (timeline[i].type === 'message' && timeline[i].role === 'user') {
      lastUserIndex = i
      break
    }
  }

  const lastUserMsg = lastUserIndex !== -1 ? messageById.get(timeline[lastUserIndex].id) : undefined
  const lastUserDeliveryStatus = lastUserMsg?.metadata?.deliveryStatus
  if (lastUserDeliveryStatus === 'sending' || lastUserDeliveryStatus === 'failed') {
    return false
  }

  const hasAgentReplyAfterLastUser =
    lastUserIndex !== -1 &&
    timeline.slice(lastUserIndex + 1).some((item) => {
      if (item.type !== 'message' || item.role === 'user') return false
      const streaming = streamingMessages[item.id]
      if (streaming && cleanMessageContent(streaming.content).trim().length > 0) {
        return true
      }
      const committed = messageById.get(item.id)
      if (!committed || committed.role === 'system' || committed.internal) return false
      if (committed.metadata?.incomplete) return false
      const hasText = cleanMessageContent(committed.content || '').trim().length > 0
      const hasAttachments = Boolean(committed.attachments && committed.attachments.length > 0)
      return hasText || hasAttachments
    })

  if (lastRunFailed && !hasAgentReplyAfterLastUser) {
    return true
  }

  const sessionFailed = normalizedStatus === 'FAILED' || normalizedStatus === 'ERROR'
  if (sessionFailed && lastUserIndex !== -1 && !hasAgentReplyAfterLastUser) {
    return true
  }

  if (connectionStatus === 'error' && !hasAgentReplyAfterLastUser) {
    return true
  }

  if (
    connectionStatus === 'disconnected' &&
    lastUserIndex !== -1 &&
    !hasAgentReplyAfterLastUser
  ) {
    return true
  }

  return false
}

export function FailedReplyCard({
  onRetry,
  onStartNewChat,
  errorMessage,
  isRetrying = false,
  className,
}: FailedReplyCardProps) {
  const user = useAuthStore((state) => state.user)
  const roleIds = useAuthStore((state) => state.roleIds)
  const isAdmin = isAdminUser(roleIds, user)

  return (
    <div
      role="alert"
      data-testid="failed-reply-card"
      className={cn(
        'mt-6 rounded-xl border border-amber-400/60 bg-amber-50/90 p-4',
        'dark:border-amber-400/40 dark:bg-amber-950/35',
        className
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-amber-200/80 text-amber-950 dark:bg-amber-400/20 dark:text-amber-200"
          aria-hidden="true"
        >
          <AlertTriangle size={16} />
        </span>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-100">
              Sorry, I couldn&apos;t finish that answer.
            </h3>
            <p className="mt-0.5 text-sm text-amber-900/90 dark:text-amber-200/90">
              This sometimes happens when the assistant is busy. Your message is saved.
            </p>
            {isAdmin && errorMessage?.trim() && (
              <p
                data-testid="failed-reply-admin-error"
                className="mt-1.5 text-xs text-text-tertiary break-words"
              >
                {errorMessage.trim()}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onRetry}
              disabled={isRetrying}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-stone-950 hover:bg-amber-400 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Try again</span>
            </button>

            {onStartNewChat && (
              <button
                type="button"
                onClick={onStartNewChat}
                className="inline-flex min-h-11 items-center px-2 text-xs font-medium text-amber-950 underline underline-offset-2 hover:text-amber-800 dark:text-amber-200 dark:hover:text-amber-100 transition-colors cursor-pointer"
              >
                Start a new chat
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

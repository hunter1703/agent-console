'use client'

import { useCallback, type RefObject } from 'react'
import { Avatar } from '@/components/common/Avatar'
import { Card } from '@/components/common/Card'
import { Skeleton } from '@/components/common/Skeleton'
import { CorrectionCard } from '@/components/chat/CorrectionCard'
import { InterruptRequestCard } from '@/components/chat/InterruptRequestCard'
import { KnowledgeToolCard, isKnowledgeTool } from '@/components/chat/KnowledgeToolCard'
import { Message } from '@/components/chat/Message'
import { OpenFileToolCard } from '@/components/chat/OpenFileToolCard'
import { PlanWidget } from '@/components/chat/PlanWidget'
import { PlainProgressCard } from '@/components/chat/PlainProgressCard'
import { ReasoningBlock } from '@/components/chat/ReasoningBlock'
import { getFriendlyPlanProgress, getFriendlyToolProgress } from '@/lib/utils/friendlyProgress'
import { SmoothText } from '@/components/chat/SmoothText'
import { ToolExecutionCard } from '@/components/chat/ToolExecutionCard'
import { TypingIndicator } from '@/components/chat/TypingIndicator'
import { FailedReplyCard, shouldShowFailedReplyCard } from '@/components/chat/FailedReplyCard'
import { VirtualTimelineList } from '@/components/chat/VirtualTimelineList'
import { WebSearchToolCard, isWebSearchTool } from '@/components/chat/WebSearchToolCard'
import type { Message as ApiMessage } from '@/lib/api/types'
import { useAuthStore } from '@/lib/store/auth'
import { isAdminUser } from '@/lib/utils/roles'
import type {
  ActiveToolCall,
  CorrectionEvent,
  StreamingMessage,
  TimelineItem,
} from '@/lib/store/chat'
import type { InterruptRequest } from '@/types/interrupt'
import { cleanMessageContent } from '@/lib/utils'
import type { Plan } from '@/types/planning'

export function ChatMessageLoadingSkeleton() {
  return (
    <div className="space-y-6 px-6 py-8" data-testid="message-loading">
      {[...Array(3)].map((_, i) => (
        <div key={i} className={`flex gap-4 ${i % 2 === 0 ? 'justify-start' : 'justify-end'}`}>
          {i % 2 === 0 && (
            <div className="flex-shrink-0">
              <Skeleton className="h-8 w-8 rounded-full" />
            </div>
          )}
          <div className={`flex-1 max-w-2xl ${i % 2 === 1 ? 'flex justify-end' : ''}`}>
            <Card className={`p-4 ${i % 2 === 1 ? 'max-w-md' : 'w-full'}`}>
              <Skeleton className="h-4 w-full mb-2" />
              <Skeleton className="h-4 w-3/4 mb-2" />
              <Skeleton className="h-4 w-5/6" />
            </Card>
          </div>
          {i % 2 === 1 && (
            <div className="flex-shrink-0">
              <Skeleton className="h-8 w-8 rounded-full" />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

/**
 * Domain-informed size estimate for the virtualizer, keyed ONLY by item type
 * so unmeasured off-screen estimates stay stable across streaming chunks.
 */
export function getTimelineItemEstimatedSize(type: TimelineItem['type'] | undefined): number {
  switch (type) {
    case 'message':
      return 110
    case 'tool_call':
      return 76
    case 'plan':
      return 76
    case 'interrupt':
      return 260
    case 'correction':
      return 150
    case 'reasoning':
      return 150
    default:
      return 150
  }
}

export interface ChatTimelineProps {
  timeline: TimelineItem[]
  streamingMessages: Record<string, StreamingMessage>
  messageById: Map<string, ApiMessage>
  activeToolCalls: Record<string, ActiveToolCall>
  activePlan: Plan | null
  interruptsMap: Map<string, InterruptRequest>
  correctionEvents: Record<string, CorrectionEvent>
  queuedMessageIds: string[]
  isStreaming: boolean
  isSending: boolean
  isReconnecting?: boolean
  lastRunFailed?: boolean
  lastRunError?: string
  userStoppedRun?: boolean
  sessionStatus?: string
  connectionStatus?: string
  activeSessionId?: string
  agentAvatar?: string
  scrollContainerRef: RefObject<HTMLDivElement | null>
  resolveAgentName: (agentId?: string) => string
  onUnsendMessage: (messageId: string) => void
  onRetryUserMessage?: (messageId: string) => void
  onRollbackMessage: (messageId: string, content: string, runId: string) => void
  onRetryLastMessage?: () => void
  onRetryAnswer?: (messageId: string, runId?: string) => void
  onStartNewChat?: () => void
  onScrollToPendingInterrupt?: () => void
  onFollowUp?: (prompt: string) => void
  actionsDisabled?: boolean
  onDismissCorrection: (correctionId: string) => void
}

export function ChatTimeline({
  timeline,
  streamingMessages,
  messageById,
  activeToolCalls,
  activePlan,
  interruptsMap,
  correctionEvents,
  queuedMessageIds,
  isStreaming,
  isSending,
  isReconnecting = false,
  lastRunFailed,
  lastRunError,
  userStoppedRun,
  sessionStatus,
  connectionStatus,
  activeSessionId,
  agentAvatar,
  scrollContainerRef,
  resolveAgentName,
  onUnsendMessage,
  onRetryUserMessage,
  onRollbackMessage,
  onRetryLastMessage,
  onRetryAnswer,
  onStartNewChat,
  onScrollToPendingInterrupt,
  onFollowUp,
  actionsDisabled = false,
  onDismissCorrection,
}: ChatTimelineProps) {
  const user = useAuthStore((state) => state.user)
  const roleIds = useAuthStore((state) => state.roleIds)
  const isAdmin = isAdminUser(roleIds, user)

  const firstCompactionTimelineId = timeline.find(
    (entry) =>
      entry.type === 'correction' &&
      correctionEvents[entry.id]?.correctionType === 'compaction'
  )?.id

  let latestAssistantMessageId: string | null = null
  for (let i = timeline.length - 1; i >= 0; i--) {
    const entry = timeline[i]
    if (entry.type !== 'message' || entry.role === 'user') continue
    const msg = messageById.get(entry.id)
    if (
      msg &&
      msg.role !== 'system' &&
      !msg.internal &&
      cleanMessageContent(msg.content || '').trim().length > 0
    ) {
      latestAssistantMessageId = entry.id
      break
    }
  }

  const estimateTimelineItemSize = useCallback(
    (idx: number) => getTimelineItemEstimatedSize(timeline[idx]?.type),
    [timeline]
  )

  const getTimelineItemKey = useCallback((idx: number) => timeline[idx].id, [timeline])

  const renderTimelineItem = (idx: number) => {
    const item = timeline[idx]
    const prevItem = idx > 0 ? timeline[idx - 1] : null

    if (item.type === 'message') {
      const streaming = streamingMessages[item.id]
      const committed = messageById.get(item.id)

      if (streaming) {
        if (streaming.role === 'system') return null
        const isUserMsg = item.role === 'user'
        const cleanStreamText = cleanMessageContent(streaming.content)
        if (!isUserMsg && !cleanStreamText.trim()) {
          return null
        }
        const displayName = isUserMsg ? 'You' : resolveAgentName(item.agentId)
        return (
          <div
            key={item.id}
            className="flex gap-4 group relative mt-10"
            data-role={isUserMsg ? 'user' : 'assistant'}
          >
            <div className="flex-shrink-0">
              <Avatar
                src={isUserMsg ? undefined : agentAvatar}
                name={displayName}
                size="sm"
                variant={isUserMsg ? 'user' : 'agent'}
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2 mb-2">
                <span className="text-sm font-semibold text-text-primary">{displayName}</span>
                <span className="text-xs text-text-tertiary">
                  {new Date(streaming.startedAt).toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="text-[15px] text-text-primary whitespace-pre-wrap break-words leading-[1.75] font-normal tracking-[-0.01em] select-text cursor-text">
                <SmoothText content={cleanStreamText} />
                {!streaming.isComplete && (
                  <span className="inline-block ml-1 w-2 h-4 bg-text-primary animate-pulse" />
                )}
              </div>
            </div>
          </div>
        )
      }

      if (committed) {
        if (committed.role === 'system' || committed.internal) return null
        const props = {
          id: committed.messageId || committed.id,
          content: committed.content,
          sender: (committed.role === 'user' ? 'user' : 'agent') as 'user' | 'agent',
          senderName:
            committed.role === 'user'
              ? 'You'
              : resolveAgentName(committed.metadata?.agentId as string | undefined),
          senderAvatar: committed.role === 'user' ? undefined : agentAvatar,
          timestamp: new Date(committed.createdTime || committed.updatedTime || 0),
          attachments: committed.attachments,
        }

        const prevCommitted =
          prevItem?.type === 'message'
            ? (messageById.get(prevItem.id) ?? streamingMessages[prevItem.id])
            : null
        const prevSender = prevCommitted
          ? ((prevCommitted as { role?: string }).role === 'user' ? 'user' : 'agent')
          : null
        const prevAgentId = prevItem?.agentId
        const prevTimestamp = prevCommitted
          ? new Date(
              (prevCommitted as { createdTime?: string; updatedTime?: string }).createdTime ||
                (prevCommitted as { createdTime?: string; updatedTime?: string }).updatedTime ||
                0
            ).getTime()
          : 0
        const timeDiff = prevCommitted ? props.timestamp.getTime() - prevTimestamp : Infinity
        const isClusteredWithPrevious =
          prevSender === props.sender &&
          prevAgentId === item.agentId &&
          timeDiff < 2 * 60 * 1000

        let resolvedAnswerRunId = committed.metadata?.runId as string | undefined
        if (!resolvedAnswerRunId && props.sender === 'agent') {
          for (let j = idx - 1; j >= 0; j--) {
            const prior = timeline[j]
            if (prior.type === 'message' && prior.role === 'user') {
              resolvedAnswerRunId = messageById.get(prior.id)?.metadata?.runId as
                | string
                | undefined
              if (resolvedAnswerRunId) break
            }
          }
        }

        return (
          <Message
            key={item.id}
            {...props}
            isClusteredWithPrevious={isClusteredWithPrevious}
            queued={queuedMessageIds.includes(item.id)}
            onUnsend={() => onUnsendMessage(item.id)}
            deliveryStatus={committed.metadata?.deliveryStatus}
            onRetrySend={
              props.sender === 'user' && onRetryUserMessage
                ? () => onRetryUserMessage(props.id)
                : undefined
            }
            onTryAgain={
              props.sender === 'agent' &&
              item.id === latestAssistantMessageId &&
              onRetryAnswer &&
              resolvedAnswerRunId
                ? () => onRetryAnswer(props.id, resolvedAnswerRunId)
                : undefined
            }
            onFollowUp={props.sender === 'agent' ? onFollowUp : undefined}
            actionsDisabled={actionsDisabled}
            onRollback={
              props.sender === 'user' &&
              !queuedMessageIds.includes(item.id) &&
              committed.metadata?.runId &&
              !isSending
                ? () =>
                    onRollbackMessage(
                      props.id,
                      props.content,
                      committed.metadata!.runId as string
                    )
                : undefined
            }
          />
        )
      }

      return null
    }

    if (item.type === 'tool_call') {
      const toolCall = activeToolCalls[item.id]
      if (!toolCall) return null

      const duration = toolCall.endTime
        ? (new Date(toolCall.endTime).getTime() - new Date(toolCall.startTime).getTime()) / 1000
        : undefined
      const agentName = toolCall.agentId ? resolveAgentName(toolCall.agentId) : undefined
      const summary = getFriendlyToolProgress(toolCall)

      let detailCard: React.ReactNode
      if (toolCall.toolName === 'open_file') {
        detailCard = (
          <OpenFileToolCard
            toolCallId={toolCall.toolCallId}
            parameters={toolCall.arguments || {}}
            result={toolCall.result}
            status={toolCall.status}
            timestamp={new Date(toolCall.startTime)}
            duration={duration}
            agentName={agentName}
          />
        )
      } else if (isKnowledgeTool(toolCall.toolName, toolCall.arguments, toolCall.result)) {
        detailCard = (
          <KnowledgeToolCard
            toolCallId={toolCall.toolCallId}
            toolName={toolCall.toolName}
            parameters={toolCall.arguments || {}}
            result={toolCall.result}
            status={toolCall.status}
            timestamp={new Date(toolCall.startTime)}
            duration={duration}
            agentName={agentName}
          />
        )
      } else if (isWebSearchTool(toolCall.toolName, toolCall.arguments, toolCall.result)) {
        detailCard = (
          <WebSearchToolCard
            toolCallId={toolCall.toolCallId}
            toolName={toolCall.toolName}
            parameters={toolCall.arguments || {}}
            result={toolCall.result}
            status={toolCall.status}
            timestamp={new Date(toolCall.startTime)}
            duration={duration}
            agentName={agentName}
          />
        )
      } else {
        detailCard = (
          <ToolExecutionCard
            toolCallId={toolCall.toolCallId}
            toolName={toolCall.toolName}
            status={toolCall.status}
            parameters={toolCall.arguments || {}}
            result={toolCall.result}
            timestamp={new Date(toolCall.startTime)}
            duration={duration}
            agentName={agentName}
          />
        )
      }

      return (
        <div key={item.id} className="mt-4">
          <PlainProgressCard summary={summary}>{detailCard}</PlainProgressCard>
        </div>
      )
    }

    if (item.type === 'plan') {
      if (!activePlan) return null
      return (
        <div key={item.id} className="mt-4">
          <PlainProgressCard summary={getFriendlyPlanProgress(activePlan)}>
            <PlanWidget plan={activePlan} />
          </PlainProgressCard>
        </div>
      )
    }

    if (item.type === 'interrupt') {
      const interrupt = interruptsMap.get(item.id)
      if (!interrupt) return null
      const agentName = interrupt.requestingAgentId
        ? resolveAgentName(interrupt.requestingAgentId)
        : undefined
      const linkedToolName = interrupt.linkedToolCallId
        ? activeToolCalls[interrupt.linkedToolCallId]?.toolName
        : undefined
      return (
        <div key={item.id} className="mt-6" data-interrupt-status={interrupt.status}>
          <InterruptRequestCard
            interrupt={interrupt}
            linkedToolName={linkedToolName}
            sessionId={activeSessionId}
            agentName={agentName}
            onEditSubmit={(_item, editNote) => onFollowUp?.(editNote)}
          />
        </div>
      )
    }

    if (item.type === 'correction') {
      const correction = correctionEvents[item.id]
      if (!correction) return null
      if (!isAdmin) {
        if (correction.correctionType === 'compaction') {
          if (item.id !== firstCompactionTimelineId) return null
          return (
            <div
              key={item.id}
              data-testid="compaction-divider"
              className="my-6 flex items-center gap-3 text-xs text-text-tertiary"
            >
              <div className="h-px flex-1 bg-border-subtle" />
              <span>Earlier messages were summarised to keep this chat fast</span>
              <div className="h-px flex-1 bg-border-subtle" />
            </div>
          )
        }
        return null
      }
      return (
        <div key={item.id} className="mt-6">
          <CorrectionCard
            correction={correction}
            onDismiss={() => onDismissCorrection(correction.correctionId)}
          />
        </div>
      )
    }

    if (item.type === 'reasoning') {
      const block = (streamingMessages[item.id] ?? messageById.get(item.id))?.reasoning?.[0]
      if (!block) return null
      const agentName = item.agentId ? resolveAgentName(item.agentId) : undefined
      return <ReasoningBlock key={item.id} block={block} agentName={agentName} />
    }

    return null
  }

  const normalizedSessionStatus = (sessionStatus || '').toUpperCase()
  const hasPendingInterrupt = Array.from(interruptsMap.values()).some(
    (item) => item.status === 'pending' && (!activeSessionId || item.sessionId === activeSessionId)
  )
  let lastUserDeliveryStatus: 'sending' | 'failed' | undefined
  for (let i = timeline.length - 1; i >= 0; i--) {
    if (timeline[i].type === 'message' && timeline[i].role === 'user') {
      lastUserDeliveryStatus = messageById.get(timeline[i].id)?.metadata?.deliveryStatus
      break
    }
  }
  const isWorkInProgress =
    !hasPendingInterrupt &&
    lastUserDeliveryStatus !== 'sending' &&
    lastUserDeliveryStatus !== 'failed' &&
    (isStreaming ||
      isSending ||
      normalizedSessionStatus === 'RUNNING' ||
      normalizedSessionStatus === 'INIT')
  const hasVisibleStreamingText = Object.values(streamingMessages).some(
    (msg) => cleanMessageContent(msg.content).trim().length > 0
  )

  const handleScrollToInterrupt = () => {
    if (onScrollToPendingInterrupt) {
      onScrollToPendingInterrupt()
      return
    }
    const target = document.querySelector('[data-interrupt-status="pending"]')
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const showFailedReply = shouldShowFailedReplyCard({
    lastRunFailed,
    userStoppedRun,
    hasPendingInterrupt,
    isReconnecting,
    sessionStatus,
    connectionStatus,
    isStreaming,
    isSending,
    timeline,
    messageById,
    streamingMessages,
  })

  return (
    <div className="space-y-0" data-testid="message-list">
      <VirtualTimelineList
        itemCount={timeline.length}
        renderItem={renderTimelineItem}
        getItemKey={getTimelineItemKey}
        estimateSize={estimateTimelineItemSize}
        scrollContainerRef={scrollContainerRef}
      />

      {hasPendingInterrupt ? (
        <div
          data-testid="waiting-for-answer"
          className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-50/80 px-4 py-2.5 text-sm text-amber-950 dark:border-amber-400/40 dark:bg-amber-950/30 dark:text-amber-100"
        >
          <span className="font-medium">Waiting for your answer</span>
          <button
            type="button"
            onClick={handleScrollToInterrupt}
            className="min-h-11 px-3 py-1.5 rounded-lg bg-amber-500 text-stone-950 text-xs font-semibold hover:bg-amber-400 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-colors cursor-pointer"
          >
            Jump to approval
          </button>
        </div>
      ) : (
        isWorkInProgress &&
        !hasVisibleStreamingText && (
          <div className="mt-6" data-testid="typing-indicator">
            <TypingIndicator />
          </div>
        )
      )}

      {showFailedReply && onRetryLastMessage && (
        <FailedReplyCard
          onRetry={onRetryLastMessage}
          onStartNewChat={onStartNewChat}
          errorMessage={lastRunError}
          isRetrying={isSending}
        />
      )}
    </div>
  )
}

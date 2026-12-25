'use client'

import { useRouter } from 'next/navigation'
import { Button } from '@/components/common/Button'
import { TokenUsageBadge } from '@/components/chat/TokenUsageBadge'
import { getAgentDisplayName } from '@/lib/hooks/useAgentInfo'
import {
  displayConversationName,
  isUntitledConversationName,
} from '@/lib/utils/displayConversationName'
import type { Agent, Session } from '@/lib/api/types'
import type { TokenUsagePayload } from '@/lib/sse/events'

export interface ChatHeaderProps {
  displayAgent?: Pick<Agent, 'id' | 'name' | 'description'> | null
  session?: Pick<Session, 'id' | 'name'> | null
  firstUserMessage?: string | null
  modelCallUsage?: Record<string, TokenUsagePayload>
  hasSidebarExpandButton?: boolean
}

export function ChatHeader({
  displayAgent,
  session,
  firstUserMessage,
  modelCallUsage,
  hasSidebarExpandButton = true,
}: ChatHeaderProps) {
  const router = useRouter()
  const hasRealSessionTitle = Boolean(
    session?.name &&
      !isUntitledConversationName(session.name) &&
      !session.name.startsWith('Chat with ')
  )
  const fallbackFromMessage = firstUserMessage?.trim()
    ? displayConversationName(session?.name, firstUserMessage, '')
    : ''
  const headingTitle = hasRealSessionTitle
    ? displayConversationName(session!.name, firstUserMessage)
    : fallbackFromMessage
      ? fallbackFromMessage
      : displayAgent
        ? `Chat with ${getAgentDisplayName(displayAgent)}`
        : session
          ? displayConversationName(session.name, firstUserMessage)
          : 'Chat'

  return (
    <header className="flex-shrink-0 border-b border-border-subtle bg-surface">
      <div className="max-w-4xl mx-auto px-4 md:px-6 py-4">
        <div className="flex items-center justify-between gap-3">
          <div className={`flex-1 min-w-0 ${hasSidebarExpandButton ? 'pl-11 md:pl-0' : ''}`}>
            <h1 className="text-xl font-semibold text-text-primary truncate">
              {headingTitle}
            </h1>
            {displayAgent?.description && (
              <p className="text-sm text-text-tertiary mt-1 line-clamp-2">
                {displayAgent.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 flex-shrink-0">
            <TokenUsageBadge usage={modelCallUsage} />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push('/dashboard')}
              className="text-xs text-text-tertiary hover:text-text-primary min-h-11"
            >
              ← Home
            </Button>
          </div>
        </div>
      </div>
    </header>
  )
}

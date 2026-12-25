'use client'

/**
 * Chat Page
 *
 * Full-featured chat interface with SSE streaming, tool execution,
 * planning cards, confirmation requests, and multi-agent sessions.
 */

import { Suspense, useRef } from 'react'
import { useRouter } from 'next/navigation'

import { ChatHeader } from '@/components/chat/ChatHeader'
import { ChatInterface } from '@/components/chat/ChatInterface'
import { ChatSidebar } from '@/components/chat/ChatSidebar'
import { ChatMessageLoadingSkeleton, ChatTimeline } from '@/components/chat/ChatTimeline'
import { ConnectionStatusBanner, ReconnectingPill } from '@/components/chat/ConnectionStatusBanner'
import { EmptyState } from '@/components/chat/EmptyState'
import { MemorySavedNotice } from '@/components/chat/MemorySavedNotice'
import { MessageInput } from '@/components/chat/MessageInput'
import { PendingInterruptBanner } from '@/components/chat/PendingInterruptBanner'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { FriendlyStateCard } from '@/components/common/FriendlyStateCard'
import { PageTransition } from '@/components/common/PageTransition'
import { isTerminalSessionStatus, useChatController } from '@/lib/hooks/useChatController'
import { formatFriendlyError } from '@/lib/utils/friendlyErrors'
import { useInterruptStore } from '@/lib/stores/interruptStore'

export default function ChatPage() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div>Loading chat...</div>}>
        <ChatPageContent />
      </Suspense>
    </ErrorBoundary>
  )
}

function ChatPageContent() {
  const router = useRouter()
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const chat = useChatController()

  const normalizedSessionStatus = (chat.activeSession?.status ?? chat.session?.status ?? '').toUpperCase()
  const isReplyInProgress =
    chat.isSending ||
    chat.isStreaming ||
    normalizedSessionStatus === 'RUNNING' ||
    normalizedSessionStatus === 'INIT'

  if (chat.agentError || chat.sessionError) {
    const friendly = formatFriendlyError(
      chat.agentError || chat.sessionError,
      chat.agentError ? 'that assistant' : 'that chat'
    )
    return (
      <PageTransition pageKey="error">
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <FriendlyStateCard
            variant="error"
            title={friendly.title}
            description={friendly.message}
            actionLabel="Choose an assistant"
            onAction={() => router.push('/agents')}
            secondaryActionLabel="Back to Home"
            onSecondaryAction={() => router.push('/dashboard')}
            className="max-w-md w-full"
          />
        </div>
      </PageTransition>
    )
  }

  return (
    <div className="h-screen bg-background flex overflow-hidden relative">
      <ChatSidebar
        isOpen={chat.isMobileSidebarOpen}
        onOpen={() => chat.setIsMobileSidebarOpen(true)}
        onClose={() => chat.setIsMobileSidebarOpen(false)}
        isCollapsed={chat.isSidebarCollapsed}
        onToggleCollapse={() => chat.setIsSidebarCollapsed(!chat.isSidebarCollapsed)}
        sidebarView={chat.sidebarView}
        onSidebarViewChange={chat.setSidebarView}
        sessionsData={chat.sessionsData}
        agentsData={chat.agentsData}
        isLoadingSessions={chat.isLoadingSessions}
        isLoadingAgents={chat.isLoadingAgents}
        activeSessionId={chat.sessionId || chat.activeSession?.sessionId}
        activeAgentId={chat.agentId || chat.sessionAgentId}
        onNewChat={chat.handleNewChat}
      />

      <PageTransition
        pageKey={chat.sessionId || chat.agentId || 'new-chat'}
        className="flex-1 flex flex-col overflow-hidden relative z-10"
      >
        <ChatHeader
          displayAgent={chat.displayAgent}
          session={chat.session ?? chat.activeSession}
          firstUserMessage={chat.firstUserMessage}
          modelCallUsage={chat.activeSession?.modelCallUsage}
          hasSidebarExpandButton={!chat.isMobileSidebarOpen}
        />

        <ReconnectingPill isVisible={Boolean(chat.activeSession?.isReconnecting)} />

        {chat.activeSession?.connectionStatus === 'error' &&
          !chat.activeSession?.isReconnecting &&
          !isTerminalSessionStatus(chat.activeSession.status) && (
            <div className="flex-shrink-0">
              <ConnectionStatusBanner
                isVisible={true}
                onReconnect={() => chat.reconnectToSession(chat.activeSession!.sessionId)}
              />
            </div>
          )}

        {chat.hasActiveInterrupts && (
          <div className="flex-shrink-0">
            <PendingInterruptBanner
              count={chat.pendingInterrupts.length}
              onScrollToFirst={chat.handleScrollToFirstInterrupt}
              onDismiss={() =>
                chat.currentSessionId &&
                useInterruptStore.getState().clearInterruptsForSession(chat.currentSessionId)
              }
              isVisible={true}
            />
          </div>
        )}

        <div className="flex-shrink-0">
          <MemorySavedNotice sessionId={chat.currentSessionId} />
        </div>

        <div className="flex-1 min-h-0">
          <ChatInterface
            tabs={undefined}
            scrollRef={scrollContainerRef}
            messages={
              chat.isWaitingForMessages ? (
                <ChatMessageLoadingSkeleton />
              ) : chat.hasMessages ? (
                <ChatTimeline
                  timeline={chat.timeline}
                  streamingMessages={chat.streamingMessages}
                  messageById={chat.messageById}
                  activeToolCalls={chat.activeToolCalls}
                  activePlan={chat.activePlan}
                  interruptsMap={chat.interruptsMap}
                  correctionEvents={chat.correctionEvents}
                  queuedMessageIds={chat.queuedMessageIds}
                  isStreaming={chat.isStreaming}
                  isSending={chat.isSending}
                  isReconnecting={chat.activeSession?.isReconnecting}
                  lastRunFailed={chat.activeSession?.lastRunFailed}
                  lastRunError={chat.activeSession?.lastRunError}
                  userStoppedRun={chat.activeSession?.userStoppedRun}
                  sessionStatus={chat.activeSession?.status ?? chat.session?.status}
                  connectionStatus={chat.activeSession?.connectionStatus}
                  activeSessionId={chat.activeSession?.sessionId}
                  agentAvatar={chat.displayAgent?.avatar}
                  scrollContainerRef={scrollContainerRef}
                  resolveAgentName={chat.resolveAgentName}
                  onUnsendMessage={chat.handleUnsendMessage}
                  onRetryUserMessage={chat.handleRetryUserMessage}
                  onRollbackMessage={chat.handleRollbackMessage}
                  onRetryAnswer={chat.handleRetryAnswer}
                  onRetryLastMessage={chat.handleRetryLastMessage}
                  onStartNewChat={chat.handleNewChat}
                  onFollowUp={(prompt) => chat.handleSendMessage(prompt)}
                  actionsDisabled={isReplyInProgress || chat.isInputDisabled}
                  onDismissCorrection={chat.removeCorrectionEvent}
                />
              ) : undefined
            }
            emptyState={
              !chat.hasMessages ? (
                <EmptyState agent={chat.displayAgent} onPromptClick={chat.handlePromptClick} />
              ) : undefined
            }
            input={
              <MessageInput
                value={chat.inputValue}
                onChange={chat.setInputValue}
                onSend={chat.handleSendMessage}
                onStop={chat.handleStopGeneration}
                isStreaming={chat.isSending || chat.isStreaming}
                canQueueWhileStreaming={Boolean(
                  chat.currentSessionId && !chat.currentSessionId.startsWith('session-')
                )}
                isStopping={chat.isStopping}
                stopSupported={chat.stopSupported}
                disabled={chat.isInputDisabled}
                placeholder="Ask anything..."
              />
            }
          />
        </div>
      </PageTransition>
    </div>
  )
}

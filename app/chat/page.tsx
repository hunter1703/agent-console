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
import { ConnectionStatusBanner } from '@/components/chat/ConnectionStatusBanner'
import { EmptyState } from '@/components/chat/EmptyState'
import { MessageInput } from '@/components/chat/MessageInput'
import { PendingInterruptBanner } from '@/components/chat/PendingInterruptBanner'
import { Button } from '@/components/common/Button'
import { Card } from '@/components/common/Card'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { PageTransition } from '@/components/common/PageTransition'
import { isTerminalSessionStatus, useChatController } from '@/lib/hooks/useChatController'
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

  if (chat.agentError || chat.sessionError) {
    return (
      <PageTransition pageKey="error">
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <Card className="p-8 text-center max-w-md">
            <h2 className="text-xl font-semibold text-text-primary mb-4">
              {chat.agentError ? 'Agent Not Found' : 'Session Not Found'}
            </h2>
            <p className="text-text-secondary mb-6">
              {chat.agentError
                ? 'The requested agent could not be found.'
                : 'The requested session could not be found.'}
            </p>
            <div className="flex gap-3 justify-center">
              <Button variant="ghost" onClick={() => router.push('/dashboard')}>
                Go to Dashboard
              </Button>
              <Button onClick={() => router.push('/agents')}>Browse Agents</Button>
            </div>
          </Card>
        </div>
      </PageTransition>
    )
  }

  return (
    <div className="h-screen bg-background flex overflow-hidden relative">
      <ChatSidebar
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
          session={chat.session}
          modelCallUsage={chat.activeSession?.modelCallUsage}
        />

        {chat.activeSession?.connectionStatus === 'error' &&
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
                  activeSessionId={chat.activeSession?.sessionId}
                  agentAvatar={chat.displayAgent?.avatar}
                  scrollContainerRef={scrollContainerRef}
                  resolveAgentName={chat.resolveAgentName}
                  onUnsendMessage={chat.handleUnsendMessage}
                  onRollbackMessage={chat.handleRollbackMessage}
                  onFollowUp={(prompt) => chat.handleSendMessage(prompt)}
                  actionsDisabled={chat.isSending || chat.isStreaming || chat.isInputDisabled}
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
                disabled={chat.isInputDisabled || chat.isSending}
                placeholder="Type your message..."
              />
            }
          />
        </div>
      </PageTransition>
    </div>
  )
}

'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'

import {
  getAgent,
  getSession,
  listAgents,
  listSessions,
  rollbackSession,
  unsendMessage,
  type FileDetails,
} from '@/lib/api/services'
import type { Agent, Session } from '@/lib/api/types'
import { useAgentInfo } from '@/lib/hooks/useAgentInfo'
import { useAgentNameResolver } from '@/lib/hooks/useAgentNameResolver'
import { useSessionStream } from '@/lib/hooks/useSessionStream'
import { queryKeys } from '@/lib/query/client'
import {
  type ChatSession,
  useActiveSession,
  useChatStore,
  useCorrectionEvents,
  useQueuedMessageIds,
  useSessionMessages,
  useStreamingState,
  useTimeline,
  useToolCalls,
} from '@/lib/store/chat'
import { useToasts, useUIStore } from '@/lib/store/ui'
import { useInterruptStore } from '@/lib/stores/interruptStore'
import { formatFriendlyError } from '@/lib/utils/friendlyErrors'

// Backend session status is passed through as an untyped string (see the status
// handling in useSessionStream), so this checks the real wire values rather than
// trusting lib/api/types.ts's SessionStatus union.
const TERMINAL_SESSION_STATUSES = new Set(['COMPLETED', 'FAILED', 'ERROR', 'CANCELLED'])

export function isTerminalSessionStatus(status: string | undefined): boolean {
  return !!status && TERMINAL_SESSION_STATUSES.has(status)
}

/**
 * (Re)opens a GET session stream for a session that already has state in the store —
 * used both to recover from a dropped invoke stream and for the manual "Reconnect"
 * banner action.
 */
export async function reconnectToSession(sessionId: string): Promise<void> {
  const { openManagedSessionStream } = await import('@/lib/sse/managedStream')
  const { getAGUIEventHandler } = await import('@/lib/sse/handler')
  const eventHandler = getAGUIEventHandler()
  const store = useChatStore.getState()

  const stream = openManagedSessionStream(sessionId, {
    onEvent: (rawData) => eventHandler.handleEvent(rawData, sessionId),
    onStatusChange: (status) => {
      useChatStore.getState().updateSession(sessionId, { connectionStatus: status })
      // Only commit partial text once reconnection is truly exhausted — see useSessionStream.ts.
      if (status === 'error') {
        useChatStore.getState().commitIncompleteStreamingMessages(sessionId)
      }
    },
    shouldReconnect: () => useChatStore.getState().sessions[sessionId]?.isStreaming === true,
  })
  store.setSSEConnection(stream)
}

export interface ChatAttachmentInput {
  type: 'file'
  fileDetails: FileDetails
}

export function useChatController() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { error } = useToasts()
  const setPageTitle = useUIStore(state => state.setPageTitle)

  // URL parameters
  const agentId = searchParams.get('agent')
  const sessionId = searchParams.get('session')

  // Chat state
  const { activeSession, setActiveSession } = useActiveSession()
  const addSession = useChatStore(state => state.addSession)
  const currentSessionId = sessionId || activeSession?.sessionId
  const { messages } = useSessionMessages(currentSessionId)
  const { streamingMessages, isStreaming } = useStreamingState()
  const { activeToolCalls } = useToolCalls(currentSessionId)

  // interruptStore isn't partitioned by session — filter strictly by currentSessionId.
  const interruptsMap = useInterruptStore((state) => state.interrupts)
  const pendingInterrupts = useMemo(
    () =>
      Array.from(interruptsMap.values()).filter(
        (c) => c.status === 'pending' && c.sessionId === currentSessionId
      ),
    [interruptsMap, currentSessionId]
  )
  const hasActiveInterrupts = pendingInterrupts.length > 0
  const { correctionEvents, removeCorrectionEvent } = useCorrectionEvents(currentSessionId)
  const timeline = useTimeline(currentSessionId)
  const queuedMessageIds = useQueuedMessageIds(currentSessionId)
  const isInputDisabled = useChatStore(state => state.isInputDisabled)
  const activePlan = useChatStore((state) =>
    currentSessionId ? state.sessions[currentSessionId]?.activePlan ?? null : null
  )

  const [inputValue, setInputValue] = useState('')
  const [isSending, setIsSending] = useState(false)
  const sendingRef = useRef(false)
  const sendGenerationRef = useRef(0)
  const sendAbortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      sendAbortControllerRef.current?.abort()
    }
  }, [])

  // Sidebar state
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [sidebarView, setSidebarView] = useState<'agents' | 'chats'>('chats')

  // Load sessions for sidebar
  const { data: sessionsData, isLoading: isLoadingSessions } = useQuery({
    queryKey: queryKeys.sessions.list({ sort: { field: 'updatedTime', order: 'DESC' } }),
    queryFn: () => listSessions({ sort: { field: 'updatedTime', order: 'DESC' } }),
    staleTime: 30 * 1000,
  })

  // Load agents for sidebar
  const { data: agentsData, isLoading: isLoadingAgents } = useQuery({
    queryKey: queryKeys.agents.list(),
    queryFn: () => listAgents(),
    staleTime: 60 * 1000,
  })

  // Load agent if specified
  const { data: agent, error: agentError } = useQuery({
    queryKey: queryKeys.agents.detail(agentId!),
    queryFn: () => getAgent(agentId!),
    enabled: !!agentId,
  })

  // Load session metadata if specified
  const {
    data: session,
    isLoading: isLoadingSession,
    error: sessionError,
  } = useQuery({
    queryKey: queryKeys.sessions.detail(sessionId!),
    queryFn: () => getSession(sessionId!),
    enabled: !!sessionId,
  })

  const sessionAgentId = session?.agentId || activeSession?.agentId
  const { agentInfo } = useAgentInfo(sessionAgentId, !!sessionAgentId)
  const displayAgent = agent || agentInfo

  const resolveAgentName = useAgentNameResolver(
    agentsData as { items: Agent[] } | undefined,
    displayAgent as Agent | undefined | null
  )

  // Set page title with immediate document.title update as fallback
  useEffect(() => {
    let title = 'Chat'
    if (agent) {
      title = `Chat with ${agent.name}`
    } else if (session) {
      title = `Session ${session.name}`
    }

    document.title = `${title} - Agent Console`
    setPageTitle(title)

    const timers = [
      setTimeout(() => {
        document.title = `${title} - Agent Console`
      }, 0),
      setTimeout(() => {
        document.title = `${title} - Agent Console`
      }, 50),
      setTimeout(() => {
        document.title = `${title} - Agent Console`
      }, 200),
    ]

    return () => timers.forEach(clearTimeout)
  }, [agent, session, setPageTitle])

  const { markNavigatingToSession } = useSessionStream(session as Session | undefined, sessionId)

  // Ensure input is enabled when page loads and no interrupts are active
  useEffect(() => {
    const chatStore = useChatStore.getState()
    if (!hasActiveInterrupts && chatStore.isInputDisabled) {
      chatStore.setInputDisabled(false)
    }
  }, [hasActiveInterrupts])

  useEffect(() => {
    if (agentError) {
      error('Failed to load agent', agentError.message)
    }
  }, [agentError, error])

  useEffect(() => {
    if (sessionError) {
      error('Failed to load session', sessionError.message)
    }
  }, [sessionError, error])

  const handleSendMessage = async (
    message: string,
    attachments?: ChatAttachmentInput[]
  ) => {
    if ((!message.trim() && (!attachments || attachments.length === 0)) || isSending || sendingRef.current) return

    sendingRef.current = true
    const myGeneration = ++sendGenerationRef.current
    const abortController = new AbortController()
    sendAbortControllerRef.current = abortController

    try {
      setIsSending(true)

      const chatStore = useChatStore.getState()
      chatStore.setInputDisabled(true)

      if (agentId || (session && session.agentId)) {
        const targetAgentId = agentId || (session && session.agentId)
        let targetSessionId = activeSession?.sessionId

        if (!targetSessionId) {
          const newSessionId = `session-${Date.now()}`
          const newSession: ChatSession = {
            sessionId: newSessionId,
            agentId: targetAgentId || '',
            name: `Chat with ${agent?.name || 'Agent'}`,
            messages: [],
            isStreaming: false,
            connectionStatus: 'disconnected' as const,
            lastActivity: new Date().toISOString(),
            id: newSessionId,
            status: 'INIT' as const,
            messageCount: 0,
            createdTime: new Date().toISOString(),
            updatedTime: new Date().toISOString(),
            toolCalls: {},
            corrections: {},
            activePlan: null,
            timeline: [],
          }

          addSession(newSession)
          markNavigatingToSession()
          setActiveSession(newSessionId)
          targetSessionId = newSessionId
        }

        const tempMessageId = `temp-user-${Date.now()}`
        const userMessage = {
          messageId: tempMessageId,
          sessionId: targetSessionId,
          role: 'user' as const,
          content: message.trim(),
          timestamp: new Date().toISOString(),
          id: tempMessageId,
          createdTime: new Date().toISOString(),
          updatedTime: new Date().toISOString(),
          attachments: attachments && attachments.length > 0
            ? attachments.map(a => ({
                name: a.fileDetails.name,
                source: a.fileDetails.source,
                type: a.fileDetails.type as 'CLOUDSTORAGE' | 'UNKNOWN',
                mimeType: a.fileDetails.mimeType,
                size: a.fileDetails.size,
              }))
            : undefined,
        }

        chatStore.updateSession(targetSessionId, {
          lastRunFailed: false,
          lastRunError: undefined,
          userStoppedRun: false,
        })
        chatStore.addMessage(targetSessionId, userMessage)
        chatStore.addTimelineItem(targetSessionId, { type: 'message', id: tempMessageId, role: 'user' })
        setInputValue('')

        if (!targetAgentId) {
          throw new Error('No agent ID available')
        }

        const { getAGUIEventHandler } = await import('@/lib/sse/handler')
        const { invokeAgentStream } = await import('@/lib/api/services')
        const eventHandler = getAGUIEventHandler()

        if (chatStore.sseConnection) {
          chatStore.sseConnection.close()
          chatStore.setSSEConnection(null)
        }

        try {
          await invokeAgentStream(
            targetAgentId,
            {
              threadId: targetSessionId.startsWith('session-') ? undefined : targetSessionId,
              text: message.trim() || undefined,
              files: attachments?.map(a => a.fileDetails),
            },
            {
              onMessageId: (realMessageId) => {
                useChatStore
                  .getState()
                  .reconcileUserMessageId(targetSessionId!, tempMessageId, realMessageId)
              },
              onSessionId: (backendSessionId) => {
                if (backendSessionId === targetSessionId) return

                const freshStore = useChatStore.getState()
                const prevId = targetSessionId!
                const tempSession = freshStore.sessions[prevId]

                if (tempSession) {
                  freshStore.addSession({
                    ...tempSession,
                    sessionId: backendSessionId,
                    id: backendSessionId,
                    messages: tempSession.messages.map((m) => ({
                      ...m,
                      sessionId: backendSessionId,
                    })),
                  })
                  freshStore.removeSession(prevId)
                  eventHandler.resetSessionIndex(prevId)
                }

                targetSessionId = backendSessionId

                if (sendGenerationRef.current === myGeneration) {
                  markNavigatingToSession()
                  setActiveSession(backendSessionId)
                  router.replace(`/chat?session=${backendSessionId}`, { scroll: false })
                }
              },
              onEvent: (rawData, sid) => {
                eventHandler.handleEvent(rawData, sid)
              },
              onError: (err) => {
                const now = new Date().toISOString()
                const id = `error-${Date.now()}`
                const sid = targetSessionId!
                const friendly = formatFriendlyError(err, 'this reply')
                useChatStore.getState().addMessage(sid, {
                  id,
                  messageId: id,
                  sessionId: sid,
                  role: 'assistant',
                  content: friendly.message,
                  createdTime: now,
                  updatedTime: now,
                })
              },
            },
            abortController.signal
          )
        } catch (apiError: unknown) {
          if (abortController.signal.aborted) {
            return
          }
          const now = new Date().toISOString()
          const id = `error-${Date.now()}`
          const sid = targetSessionId!
          const isRealSession = !sid.startsWith('session-')
          const canReconnect = isRealSession && sendGenerationRef.current === myGeneration
          const apiMessage = (apiError as { message?: string })?.message

          chatStore.addMessage(sid, {
            id,
            messageId: id,
            sessionId: sid,
            role: 'assistant',
            content: apiMessage?.includes('timeout')
              ? 'Request timed out. Please try again.'
              : canReconnect
                ? 'Lost connection while the agent was responding. Reconnecting…'
                : 'An error occurred while processing your message. Please try again.',
            createdTime: now,
            updatedTime: now,
          })

          if (canReconnect) {
            await reconnectToSession(sid)
          }
        }
      } else {
        error('No agent selected', 'Choose an agent from "My Agents" before starting a conversation.')
      }
    } catch (err: unknown) {
      const messageText = (err as { message?: string })?.message || 'Unexpected error'
      console.error('Failed to send message', messageText)
      error('Failed to send message', messageText)
    } finally {
      setIsSending(false)
      sendingRef.current = false
      if (sendAbortControllerRef.current === abortController) {
        sendAbortControllerRef.current = null
      }
      useChatStore.getState().setInputDisabled(false)
    }
  }

  const handlePromptClick = (prompt: string) => {
    setInputValue(prompt)
  }

  const handleRetryLastMessage = () => {
    for (let i = allMessages.length - 1; i >= 0; i--) {
      const msg = allMessages[i]
      if (msg.role === 'user') {
        const attachments: ChatAttachmentInput[] | undefined = msg.attachments?.map((att) => ({
          type: 'file',
          fileDetails: {
            name: att.name,
            source: att.source,
            type: att.type,
            mimeType: att.mimeType,
            size: att.size,
          },
        }))
        void handleSendMessage(msg.content, attachments)
        return
      }
    }
  }

  const handleStopGeneration = () => {
    sendGenerationRef.current++
    sendAbortControllerRef.current?.abort()
    sendAbortControllerRef.current = null

    const chatStore = useChatStore.getState()
    if (chatStore.sseConnection) {
      chatStore.sseConnection.close()
      chatStore.setSSEConnection(null)
    }

    if (currentSessionId) {
      chatStore.commitIncompleteStreamingMessages(currentSessionId)
      chatStore.updateSession(currentSessionId, {
        isStreaming: false,
        connectionStatus: 'disconnected',
      })
    }

    setIsSending(false)
    sendingRef.current = false
    chatStore.setInputDisabled(false)
  }

  const handleNewChat = async () => {
    const targetAgentId = agentId || session?.agentId || sessionAgentId || displayAgent?.id

    if (!targetAgentId) {
      error('No agent selected', 'Choose an agent to start a new chat with.')
      setSidebarView('agents')
      return
    }

    sendGenerationRef.current++
    sendAbortControllerRef.current?.abort()
    sendAbortControllerRef.current = null

    const chatStore = useChatStore.getState()
    if (chatStore.sseConnection) {
      chatStore.sseConnection.close()
      chatStore.setSSEConnection(null)
    }

    if (currentSessionId?.startsWith('session-')) {
      chatStore.removeSession(currentSessionId)
      const { getAGUIEventHandler } = await import('@/lib/sse/handler')
      getAGUIEventHandler().resetSessionIndex(currentSessionId)
    }

    chatStore.setActiveSession(null)
    setInputValue('')
    router.replace(`/chat?agent=${targetAgentId}`, { scroll: false })
  }

  const handleUnsendMessage = async (messageId: string) => {
    if (!currentSessionId) return
    try {
      await unsendMessage(currentSessionId, messageId)
      useChatStore.getState().removeMessage(currentSessionId, messageId)
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status
      if (status === 409) {
        useChatStore.getState().clearQueuedMessage(currentSessionId, messageId)
        error('Too late to unsend', 'The agent has already picked up this message.')
      } else {
        error('Failed to unsend message', (err as { message?: string })?.message)
      }
    }
  }

  const handleRollbackMessage = async (messageId: string, content: string, runId: string) => {
    if (!currentSessionId) return
    try {
      await rollbackSession(currentSessionId, runId)
      useChatStore.getState().removeMessagesFrom(currentSessionId, messageId)
      setInputValue(content)
    } catch (err: unknown) {
      if ((err as { status?: number })?.status === 409) {
        error('Cannot roll back now', 'The agent is still working on this session.')
      } else {
        error('Failed to roll back', (err as Error)?.message)
      }
    }
  }

  const handleScrollToFirstInterrupt = () => {
    const firstInterrupt = document.querySelector('[data-interrupt-status="pending"]')
    firstInterrupt?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const allMessages = useMemo(() => messages || [], [messages])
  const messageById = useMemo(() => {
    const map = new Map<string, (typeof allMessages)[0]>()
    for (const msg of allMessages) {
      map.set(msg.messageId || msg.id, msg)
    }
    return map
  }, [allMessages])

  const hasValidContext = !!(sessionId || agentId)
  const hasVisibleMessages =
    allMessages.some((m) => !m.internal && m.role !== 'system') ||
    Object.values(streamingMessages).some((m) => m.role !== 'system')
  const hasMessages = hasValidContext && hasVisibleMessages
  const isLoadingSessionData = Boolean(isLoadingSession && sessionId)
  const isWaitingForMessages = hasValidContext && !hasMessages && isLoadingSessionData

  return {
    agentId,
    sessionId,
    sessionAgentId,
    currentSessionId,
    activeSession,
    session,
    displayAgent,
    agentError,
    sessionError,
    sessionsData,
    agentsData,
    isLoadingSessions,
    isLoadingAgents,
    isSidebarCollapsed,
    setIsSidebarCollapsed,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    sidebarView,
    setSidebarView,
    inputValue,
    setInputValue,
    isSending,
    isInputDisabled,
    isStreaming,
    streamingMessages,
    allMessages,
    messageById,
    timeline,
    activeToolCalls,
    activePlan,
    interruptsMap,
    pendingInterrupts,
    hasActiveInterrupts,
    correctionEvents,
    removeCorrectionEvent,
    queuedMessageIds,
    hasMessages,
    isWaitingForMessages,
    resolveAgentName,
    handleSendMessage,
    handleRetryLastMessage,
    handlePromptClick,
    handleStopGeneration,
    handleNewChat,
    handleUnsendMessage,
    handleRollbackMessage,
    handleScrollToFirstInterrupt,
    reconnectToSession,
  }
}

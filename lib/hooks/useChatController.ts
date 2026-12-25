'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'

import {
  isConversationStopSupported,
  markConversationStopUnsupported,
} from '@/lib/api/conversationPaths'
import {
  getAgent,
  getSession,
  listAgents,
  listSessions,
  rollbackSession,
  stopConversation,
  unsendMessage,
  type FileDetails,
} from '@/lib/api/services'
import type { Agent, Session } from '@/lib/api/types'
import { useAgentInfo } from '@/lib/hooks/useAgentInfo'
import { useAgentNameResolver } from '@/lib/hooks/useAgentNameResolver'
import { useConversationTitleSync } from '@/lib/hooks/useConversationTitleSync'
import { useSessionStream } from '@/lib/hooks/useSessionStream'
import { queryKeys } from '@/lib/query/client'
import {
  displayConversationName,
  getFirstUserMessageContent,
  isUntitledConversationName,
} from '@/lib/utils/displayConversationName'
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

export const SEND_RETRY_DELAYS_MS = [1000, 3000, 7000] as const

const RETRYABLE_INVOKE_STATUSES = new Set([500, 502, 503, 504])
const NON_RETRYABLE_INVOKE_STATUSES = new Set([400, 401, 403, 404, 409])

export function isRetryableInvokeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return true
  const status =
    'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined
  if (status !== undefined) {
    if (NON_RETRYABLE_INVOKE_STATUSES.has(status)) return false
    return RETRYABLE_INVOKE_STATUSES.has(status)
  }
  const msg =
    'message' in err && typeof (err as { message?: unknown }).message === 'string'
      ? (err as { message: string }).message
      : ''
  const match = msg.match(/\bHTTP\s+(\d{3})\b/i)
  if (match) {
    const parsed = Number(match[1])
    if (NON_RETRYABLE_INVOKE_STATUSES.has(parsed)) return false
    return RETRYABLE_INVOKE_STATUSES.has(parsed)
  }
  return true
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'))
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function isTerminalSessionStatus(status: string | undefined): boolean {
  return !!status && TERMINAL_SESSION_STATUSES.has(status)
}

/**
 * (Re)opens a GET session stream for a session that already has state in the store —
 * used both to recover from a dropped invoke stream and for the manual "Reconnect"
 * banner action.
 */
export async function reconnectToSession(
  sessionId: string,
  options?: { initialReconnect?: boolean }
): Promise<void> {
  const { openManagedSessionStream } = await import('@/lib/sse/managedStream')
  const { getAGUIEventHandler } = await import('@/lib/sse/handler')
  const eventHandler = getAGUIEventHandler()
  eventHandler.handoffStreamSource(sessionId, 'invoke', 'managed')
  const store = useChatStore.getState()

  if (options?.initialReconnect) {
    store.updateSession(sessionId, {
      connectionStatus: 'connecting',
      isReconnecting: true,
    })
  }

  const stream = openManagedSessionStream(sessionId, {
    initialReconnect: options?.initialReconnect,
    onEvent: (rawData) => {
      const chat = useChatStore.getState()
      if (chat.sessions[sessionId]?.isReconnecting) {
        chat.updateSession(sessionId, {
          connectionStatus: 'connected',
          isReconnecting: false,
        })
      }
      eventHandler.handleEvent(rawData, sessionId, 'managed')
    },
    onStatusChange: (status, meta) => {
      const chat = useChatStore.getState()
      chat.updateSession(sessionId, {
        connectionStatus: status,
        ...(meta?.isReconnecting !== undefined
          ? { isReconnecting: meta.isReconnecting }
          : status === 'connected' || status === 'error'
            ? { isReconnecting: false }
            : {}),
      })
      // Only commit partial text once reconnection is truly exhausted — see useSessionStream.ts.
      if (status === 'error') {
        chat.commitIncompleteStreamingMessages(sessionId)
      }
    },
    shouldReconnect: () => {
      const s = useChatStore.getState().sessions[sessionId]
      const hasPendingPause = Array.from(
        useInterruptStore.getState().interrupts.values()
      ).some((i) => i.sessionId === sessionId && i.status === 'pending')
      if (hasPendingPause) return false
      return s?.isStreaming === true || (s?.queuedMessageIds?.length ?? 0) > 0
    },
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
  const [stopPending, setStopPending] = useState(false)
  const isStopping = stopPending && (isStreaming || isSending)
  const [stopSupported, setStopSupported] = useState(() => isConversationStopSupported())
  const sendingRef = useRef(false)
  const sendGenerationRef = useRef(0)
  const sendAbortControllerRef = useRef<AbortController | null>(null)
  const stopQuietTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      sendAbortControllerRef.current?.abort()
      if (stopQuietTimerRef.current) clearTimeout(stopQuietTimerRef.current)
    }
  }, [])

  // Once the run finishes (via RUN_FINISHED, RUN_ERROR, or quiet timeout), clear any quiet timer
  useEffect(() => {
    if (!isStreaming && !isSending && stopQuietTimerRef.current) {
      clearTimeout(stopQuietTimerRef.current)
      stopQuietTimerRef.current = null
    }
  }, [isStreaming, isSending])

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

  const allMessages = useMemo(() => messages || [], [messages])
  const firstUserMessage = useMemo(
    () => getFirstUserMessageContent(allMessages),
    [allMessages]
  )

  // Set page title with immediate document.title update as fallback
  useEffect(() => {
    const resolvedSessionName = session?.name ?? activeSession?.name
    let title = 'Chat'
    if (resolvedSessionName && !isUntitledConversationName(resolvedSessionName)) {
      title = resolvedSessionName
    } else if (firstUserMessage) {
      title = displayConversationName(resolvedSessionName, firstUserMessage)
    } else if (agent) {
      title = `Chat with ${agent.name}`
    } else if (session) {
      title = displayConversationName(session.name)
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
  }, [agent, session, activeSession?.name, firstUserMessage, setPageTitle])

  useConversationTitleSync({
    sessionId: currentSessionId,
    currentName: session?.name ?? activeSession?.name,
    runFinishedCount: activeSession?.runFinishedCount ?? 0,
  })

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

  const sendUserMessage = async (
    message: string,
    attachments?: ChatAttachmentInput[],
    retryTarget?: { localMessageId: string; clientMessageId: string }
  ) => {
    if (!message.trim() && (!attachments || attachments.length === 0)) return

    const existingConvId = activeSession?.sessionId
    const canQueueIntoExisting = Boolean(
      existingConvId && !existingConvId.startsWith('session-')
    )
    if ((isSending || sendingRef.current) && !canQueueIntoExisting) return

    const isQueueingFollowUp =
      !retryTarget &&
      canQueueIntoExisting &&
      Boolean(activeSession?.isStreaming || isSending || sendingRef.current)

    sendingRef.current = true
    const myGeneration = isQueueingFollowUp ? sendGenerationRef.current : ++sendGenerationRef.current
    const abortController = new AbortController()
    if (!isQueueingFollowUp) {
      sendAbortControllerRef.current = abortController
    }

    try {
      if (!isQueueingFollowUp) {
        setStopPending(false)
        setIsSending(true)
      }

      const chatStore = useChatStore.getState()

      const resolvedTargetAgentId = agentId || session?.agentId || activeSession?.agentId
      if (resolvedTargetAgentId) {
        const targetAgentId = resolvedTargetAgentId
        let targetSessionId = activeSession?.sessionId

        if (!targetSessionId) {
          const newSessionId = `session-${Date.now()}`
          const newSession: ChatSession = {
            sessionId: newSessionId,
            agentId: targetAgentId || '',
            name: '',
            messages: [],
            isStreaming: false,
            connectionStatus: 'disconnected' as const,
            lastActivity: new Date().toISOString(),
            id: newSessionId,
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

        const clientMessageId =
          retryTarget?.clientMessageId ||
          (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
        let currentLocalMessageId = retryTarget?.localMessageId || `temp-user-${clientMessageId}`

        const mappedAttachments =
          attachments && attachments.length > 0
            ? attachments.map(a => ({
                name: a.fileDetails.name,
                source: a.fileDetails.source,
                type: a.fileDetails.type as 'CLOUDSTORAGE' | 'UNKNOWN',
                mimeType: a.fileDetails.mimeType,
                size: a.fileDetails.size,
              }))
            : undefined

        chatStore.updateSession(targetSessionId, {
          lastRunFailed: false,
          lastRunError: undefined,
          userStoppedRun: false,
        })

        if (retryTarget) {
          chatStore.updateMessage(targetSessionId, currentLocalMessageId, {
            metadata: {
              clientMessageId,
              deliveryStatus: 'sending',
            },
          })
        } else {
          const now = new Date().toISOString()
          chatStore.addMessage(targetSessionId, {
            messageId: currentLocalMessageId,
            sessionId: targetSessionId,
            role: 'user' as const,
            content: message.trim(),
            id: currentLocalMessageId,
            createdTime: now,
            updatedTime: now,
            metadata: {
              clientMessageId,
            },
            attachments: mappedAttachments,
          })
          chatStore.addTimelineItem(targetSessionId, {
            type: 'message',
            id: currentLocalMessageId,
            role: 'user',
          })
          if (isQueueingFollowUp) {
            chatStore.markMessageQueued(targetSessionId, currentLocalMessageId)
          }
          setInputValue('')
        }

        if (!targetAgentId) {
          throw new Error('No agent ID available')
        }

        const { getAGUIEventHandler } = await import('@/lib/sse/handler')
        const { invokeAgentStream } = await import('@/lib/api/services')
        const eventHandler = getAGUIEventHandler()

        if (!isQueueingFollowUp && chatStore.sseConnection) {
          chatStore.sseConnection.close()
          chatStore.setSSEConnection(null)
        }

        let streamCompletedOrAccepted = false
        const prevRunFinishedCount = chatStore.sessions[targetSessionId]?.runFinishedCount ?? 0

        for (let attempt = 0; attempt <= SEND_RETRY_DELAYS_MS.length; attempt++) {
          if (abortController.signal.aborted) {
            return
          }
          if (attempt > 0) {
            useChatStore.getState().updateMessage(targetSessionId!, currentLocalMessageId, {
              metadata: {
                clientMessageId,
                deliveryStatus: 'sending',
              },
            })
          }

          let clearedDeliveryStatus = false
          const clearDeliveryStatus = () => {
            if (clearedDeliveryStatus) return
            clearedDeliveryStatus = true
            useChatStore.getState().updateMessage(targetSessionId!, currentLocalMessageId, {
              metadata: {
                clientMessageId,
                deliveryStatus: undefined,
              },
            })
          }

          try {
            await invokeAgentStream(
              targetAgentId,
              {
                messageId: clientMessageId,
                threadId: targetSessionId.startsWith('session-') ? undefined : targetSessionId,
                text: message.trim() || undefined,
                files: attachments?.map(a => a.fileDetails),
              },
              {
                onMessageId: (realMessageId) => {
                  const prevLocalId = currentLocalMessageId
                  currentLocalMessageId = realMessageId
                  clearedDeliveryStatus = true
                  const store = useChatStore.getState()
                  store.updateMessage(targetSessionId!, prevLocalId, {
                    metadata: {
                      clientMessageId,
                      deliveryStatus: undefined,
                    },
                  })
                  store.reconcileUserMessageId(targetSessionId!, prevLocalId, realMessageId)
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
                  clearDeliveryStatus()
                  eventHandler.handleEvent(rawData, sid, 'invoke')
                },
                headerOnly: isQueueingFollowUp,
                onError: () => {
                  if (!targetSessionId || targetSessionId.startsWith('session-')) return
                  useChatStore.getState().updateSession(targetSessionId, {
                    connectionStatus: 'connecting',
                  })
                },
              },
              abortController.signal
            )

            clearDeliveryStatus()
            streamCompletedOrAccepted = true
            break
          } catch (apiError: unknown) {
            if (abortController.signal.aborted) {
              return
            }

            const wasAccepted = Boolean((apiError as { accepted?: boolean })?.accepted)
            if (wasAccepted) {
              clearDeliveryStatus()
              streamCompletedOrAccepted = true
              break
            }

            const canRetry =
              attempt < SEND_RETRY_DELAYS_MS.length && isRetryableInvokeError(apiError)

            if (canRetry) {
              useChatStore.getState().updateMessage(targetSessionId!, currentLocalMessageId, {
                metadata: {
                  clientMessageId,
                  deliveryStatus: 'sending',
                },
              })
              try {
                await waitWithAbort(SEND_RETRY_DELAYS_MS[attempt], abortController.signal)
              } catch {
                return
              }
              continue
            }

            // Exhausted retries or received a non-retryable client error (e.g. 400/401/403/404/409).
            useChatStore.getState().updateMessage(targetSessionId!, currentLocalMessageId, {
              metadata: {
                clientMessageId,
                deliveryStatus: 'failed',
              },
            })
            if (isQueueingFollowUp) {
              useChatStore.getState().clearQueuedMessage(targetSessionId!, currentLocalMessageId)
            }
            if (!isRetryableInvokeError(apiError)) {
              const friendly = formatFriendlyError(apiError, 'this message')
              error(friendly.title, friendly.message)
            }
            break
          }
        }

        // If the accepted stream finished while follow-up messages are still queued OR while the run
        // ended without RUN_FINISHED / RUN_ERROR / pending approval (e.g. backend restart or hand-over),
        // immediately open the single managed conversation stream so remaining events arrive.
        if (
          streamCompletedOrAccepted &&
          !isQueueingFollowUp &&
          !abortController.signal.aborted &&
          targetSessionId &&
          !targetSessionId.startsWith('session-')
        ) {
          const latestState = useChatStore.getState()
          const latestSession = latestState.sessions[targetSessionId]
          const hasQueued = (latestSession?.queuedMessageIds?.length ?? 0) > 0
          const stillStreaming = latestSession?.isStreaming === true
          const hasNewTerminalFinish =
            (latestSession?.runFinishedCount ?? 0) > prevRunFinishedCount
          const hasFailed = latestSession?.lastRunFailed === true
          const userStopped = latestSession?.userStoppedRun === true
          const hasPendingPause = Array.from(
            useInterruptStore.getState().interrupts.values()
          ).some((i) => i.sessionId === targetSessionId && i.status === 'pending')
          const interruptedMidRun =
            !hasNewTerminalFinish && !hasFailed && !userStopped && !hasPendingPause
          const hasOpenStream = Boolean(
            latestState.sseConnection && latestState.sseConnection.readyState !== 2
          )
          if (
            (hasQueued || stillStreaming || interruptedMidRun) &&
            !hasOpenStream &&
            sendGenerationRef.current === myGeneration
          ) {
            await reconnectToSession(targetSessionId, {
              initialReconnect: interruptedMidRun,
            })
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
      if (!isQueueingFollowUp) {
        setIsSending(false)
        sendingRef.current = false
        if (sendAbortControllerRef.current === abortController) {
          sendAbortControllerRef.current = null
        }
        useChatStore.getState().setInputDisabled(false)
      }
    }
  }

  const handleSendMessage = async (
    message: string,
    attachments?: ChatAttachmentInput[]
  ) => sendUserMessage(message, attachments)

  const handleRetryUserMessage = async (messageId: string) => {
    const msg = messageById.get(messageId)
    if (!msg || msg.role !== 'user') return
    const clientMessageId =
      (msg.metadata?.clientMessageId as string | undefined) || msg.messageId || msg.id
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
    await sendUserMessage(msg.content, attachments, {
      localMessageId: msg.messageId || msg.id,
      clientMessageId,
    })
  }

  const handlePromptClick = (prompt: string) => {
    setInputValue(prompt)
  }

  const messageById = useMemo(() => {
    const map = new Map<string, (typeof allMessages)[0]>()
    for (const msg of allMessages) {
      map.set(msg.messageId || msg.id, msg)
    }
    return map
  }, [allMessages])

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

  const finishLocalStop = (targetId?: string) => {
    sendGenerationRef.current++
    sendAbortControllerRef.current?.abort()
    sendAbortControllerRef.current = null

    const chatStore = useChatStore.getState()
    if (chatStore.sseConnection) {
      chatStore.sseConnection.close()
      chatStore.setSSEConnection(null)
    }

    if (targetId) {
      chatStore.commitIncompleteStreamingMessages(targetId)
      chatStore.updateSession(targetId, {
        isStreaming: false,
        userStoppedRun: true,
        lastRunFailed: false,
        connectionStatus: 'disconnected',
      })
    }

    setIsSending(false)
    setStopPending(false)
    sendingRef.current = false
    chatStore.setInputDisabled(false)
  }

  const handleStopGeneration = async () => {
    if (isStopping) return

    const targetId = currentSessionId
    if (!targetId || targetId.startsWith('session-')) {
      finishLocalStop(targetId)
      return
    }

    const chatStore = useChatStore.getState()
    chatStore.updateSession(targetId, {
      userStoppedRun: true,
      lastRunFailed: false,
    })
    setStopPending(true)

    try {
      await stopConversation(targetId)

      // Keep the stream open waiting for RUN_FINISHED, RUN_ERROR, or quiet period
      if (stopQuietTimerRef.current) clearTimeout(stopQuietTimerRef.current)
      stopQuietTimerRef.current = setTimeout(() => {
        stopQuietTimerRef.current = null
        const store = useChatStore.getState()
        store.commitIncompleteStreamingMessages(targetId)
        store.updateSession(targetId, {
          isStreaming: false,
          userStoppedRun: true,
          lastRunFailed: false,
        })
        setIsSending(false)
        setStopPending(false)
        sendingRef.current = false
        store.setInputDisabled(false)
      }, 5000)
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status
      if (status === 404) {
        // Legacy backend without /stop: hide the Stop button for the rest of the session
        markConversationStopUnsupported()
        setStopSupported(false)
        finishLocalStop(targetId)
      } else {
        setStopPending(false)
        error('Could not stop right now', 'Please try again in a moment.')
      }
    }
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
        error('Too late — the assistant has already read it')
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
        error('Please wait for the current answer to finish')
      } else {
        error('Failed to roll back', (err as Error)?.message)
      }
    }
  }

  const handleRetryAnswer = async (assistantMessageId: string, explicitRunId?: string) => {
    if (!currentSessionId) return

    const assistantIdx = allMessages.findIndex(
      (m) => (m.messageId || m.id) === assistantMessageId
    )
    if (assistantIdx < 0) return

    const assistantMsg = allMessages[assistantIdx]
    const resolvedRunId =
      explicitRunId || (assistantMsg.metadata?.runId as string | undefined)

    // Find the user message that started this run (matching runId first, else nearest prior user turn)
    let starterUserMsg: (typeof allMessages)[number] | undefined
    for (let i = assistantIdx - 1; i >= 0; i--) {
      const candidate = allMessages[i]
      if (candidate.role !== 'user') continue
      if (resolvedRunId && candidate.metadata?.runId === resolvedRunId) {
        starterUserMsg = candidate
        break
      }
      if (!starterUserMsg) starterUserMsg = candidate
    }

    const rollbackRunId =
      resolvedRunId || (starterUserMsg?.metadata?.runId as string | undefined)
    if (!rollbackRunId || !starterUserMsg) return

    try {
      await rollbackSession(currentSessionId, rollbackRunId)
      const attachments: ChatAttachmentInput[] | undefined =
        starterUserMsg.attachments?.map((att) => ({
          type: 'file',
          fileDetails: {
            name: att.name,
            source: att.source,
            type: att.type,
            mimeType: att.mimeType,
            size: att.size,
          },
        }))
      useChatStore
        .getState()
        .removeMessagesFrom(currentSessionId, starterUserMsg.messageId || starterUserMsg.id)
      await handleSendMessage(starterUserMsg.content, attachments)
    } catch (err: unknown) {
      if ((err as { status?: number })?.status === 409) {
        error('Please wait for the current answer to finish')
      } else {
        error('Could not replace answer', (err as Error)?.message)
      }
    }
  }

  const handleScrollToFirstInterrupt = () => {
    const firstInterrupt = document.querySelector('[data-interrupt-status="pending"]')
    firstInterrupt?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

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
    isStopping,
    stopSupported,
    isInputDisabled,
    isStreaming,
    streamingMessages,
    allMessages,
    firstUserMessage,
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
    handleRetryUserMessage,
    handleRetryLastMessage,
    handlePromptClick,
    handleStopGeneration,
    handleNewChat,
    handleUnsendMessage,
    handleRollbackMessage,
    handleRetryAnswer,
    handleScrollToFirstInterrupt,
    reconnectToSession,
  }
}

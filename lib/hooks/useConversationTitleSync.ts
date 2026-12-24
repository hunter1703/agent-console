'use client'

import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getSession } from '@/lib/api/services'
import { queryKeys } from '@/lib/query/client'
import { useChatStore } from '@/lib/store/chat'
import { isUntitledConversationName } from '@/lib/utils/displayConversationName'

/**
 * Refetch schedule (offsets from first RUN_FINISHED): 3s, 8s, 15s (cumulative).
 * Three total tries, never polling beyond 15s.
 */
const TITLE_RETRY_DELAYS_MS = [3000, 5000, 7000] as const

interface UseConversationTitleSyncOptions {
  sessionId?: string
  currentName?: string | null
  runFinishedCount: number
}

/**
 * Polls `GET /v1/catalog/Conversation/{id}` at 3 s, 8 s and 15 s after the first
 * RUN_FINISHED of an untitled conversation, updating the header cache and session lists
 * as soon as the backend generates a real title.
 */
export function useConversationTitleSync({
  sessionId,
  currentName,
  runFinishedCount,
}: UseConversationTitleSyncOptions): void {
  const queryClient = useQueryClient()
  const syncedSessionIdsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (!sessionId || sessionId.startsWith('session-')) return
    if (runFinishedCount < 1) return
    if (!isUntitledConversationName(currentName)) return
    if (syncedSessionIdsRef.current.has(sessionId)) return

    syncedSessionIdsRef.current.add(sessionId)

    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    const attemptRefetch = (attemptIndex: number) => {
      if (cancelled || attemptIndex >= TITLE_RETRY_DELAYS_MS.length) return

      timer = setTimeout(async () => {
        if (cancelled) return
        try {
          const updated = await getSession(sessionId)
          if (cancelled) return

          const nextName = updated?.name?.trim()
          if (nextName && !isUntitledConversationName(nextName) && nextName !== currentName) {
            queryClient.setQueryData(queryKeys.sessions.detail(sessionId), updated)
            useChatStore.getState().updateSession(sessionId, { name: nextName })
            await queryClient.invalidateQueries({ queryKey: queryKeys.sessions.lists() })
            return
          }
        } catch {
          // Non-fatal: wait for the next scheduled attempt if any remain.
        }

        attemptRefetch(attemptIndex + 1)
      }, TITLE_RETRY_DELAYS_MS[attemptIndex])
    }

    attemptRefetch(0)

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [sessionId, currentName, runFinishedCount, queryClient])
}

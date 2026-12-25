'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/common/Button'
import { Card } from '@/components/common/Card'
import { PageTransition } from '@/components/common/PageTransition'
import { WinCelebration } from '@/components/common/WinCelebration'
import { InterruptRequestCard } from '@/components/chat/InterruptRequestCard'
import { ENABLE_APPROVALS_API, listPendingApprovals, type PendingApprovalItem } from '@/lib/api/approvals'
import { listAgents, listSessions } from '@/lib/api/services'
import { queryKeys } from '@/lib/query/client'
import { useChatStore } from '@/lib/store/chat'
import {
  displayConversationName,
  getFirstUserMessageContent,
} from '@/lib/utils/displayConversationName'
import { useToasts, useUIStore } from '@/lib/store/ui'
import { useInterruptStore } from '@/lib/stores/interruptStore'

export default function ApprovalsPage() {
  const router = useRouter()
  const setPageTitle = useUIStore(state => state.setPageTitle)
  const { success } = useToasts()
  const interruptsMap = useInterruptStore(state => state.interrupts)
  const hadPendingRef = useRef(false)
  const [showCelebration, setShowCelebration] = useState(false)

  useEffect(() => {
    document.title = 'Approvals - Agent Console'
    setPageTitle('Approvals')
  }, [setPageTitle])

  const { data: remoteApprovals = [], isLoading: isLoadingRemote } = useQuery({
    queryKey: ['approvals', 'pending'],
    queryFn: listPendingApprovals,
    enabled: ENABLE_APPROVALS_API,
    staleTime: 15 * 1000,
  })

  const { data: sessionsData } = useQuery({
    queryKey: queryKeys.sessions.list({ sort: { field: 'updatedTime', order: 'DESC' } }),
    queryFn: () => listSessions({ sort: { field: 'updatedTime', order: 'DESC' } }),
    staleTime: 30 * 1000,
  })

  const { data: agentsData } = useQuery({
    queryKey: queryKeys.agents.list(),
    queryFn: () => listAgents(),
    staleTime: 60 * 1000,
  })

  const chatSessionsInStore = useChatStore((state) => state.sessions)

  const sessionNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of sessionsData?.items || []) {
      map.set(
        s.id,
        displayConversationName(
          s.name,
          getFirstUserMessageContent(chatSessionsInStore[s.id]?.messages)
        )
      )
    }
    return map
  }, [sessionsData, chatSessionsInStore])

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const a of agentsData?.items || []) {
      map.set(a.id, a.displayName || a.name)
    }
    return map
  }, [agentsData])

  const pendingApprovals = useMemo<PendingApprovalItem[]>(() => {
    const merged = new Map<string, PendingApprovalItem>()

    for (const item of remoteApprovals) {
      if (item.status === 'pending') {
        merged.set(item.id, item)
      }
    }

    for (const item of interruptsMap.values()) {
      if (item.status === 'pending') {
        merged.set(item.id, {
          ...item,
          sessionName: sessionNameById.get(item.sessionId),
          agentName: item.requestingAgentId ? agentNameById.get(item.requestingAgentId) : undefined,
        })
      }
    }

    return Array.from(merged.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  }, [remoteApprovals, interruptsMap, sessionNameById, agentNameById])

  useEffect(() => {
    if (pendingApprovals.length > 0) {
      hadPendingRef.current = true
    } else if (hadPendingRef.current && !isLoadingRemote) {
      hadPendingRef.current = false
      setShowCelebration(true)
      success('All caught up!', 'You cleared every waiting approval.')
    }
  }, [pendingApprovals.length, isLoadingRemote, success])

  return (
    <PageTransition pageKey="approvals">
      <WinCelebration active={showCelebration} onComplete={() => setShowCelebration(false)} />
      <div className="min-h-full bg-background">
        <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
            <div>
              <h1 className="text-3xl font-bold text-text-primary">Approvals</h1>
              <p className="text-text-secondary mt-1">
                {pendingApprovals.length > 0
                  ? `${pendingApprovals.length} ${pendingApprovals.length === 1 ? 'item is' : 'items are'} waiting for your okay`
                  : 'Review items where an assistant is waiting for your okay.'}
              </p>
            </div>
          </div>

          {isLoadingRemote && pendingApprovals.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-sm text-text-secondary">Checking for pending approvals…</p>
            </Card>
          ) : pendingApprovals.length === 0 ? (
            <Card className="p-8 text-center">
              <CheckCircle2 size={40} className="mx-auto text-success mb-3" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-text-primary mb-1">All caught up</h2>
              <p className="text-sm text-text-secondary mb-6">
                Nothing is waiting for your approval right now.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button onClick={() => router.push('/sessions')} className="min-h-11">
                  Open your chats
                </Button>
                <Button variant="ghost" onClick={() => router.push('/dashboard')} className="min-h-11">
                  Back to Home
                </Button>
              </div>
            </Card>
          ) : (
            <div className="space-y-4">
              {pendingApprovals.map((approval) => (
                <Card key={approval.id} className="p-4 md:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-text-tertiary">
                        {approval.sessionName || 'Active conversation'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => router.push(`/chat?session=${approval.sessionId}`)}
                      className="inline-flex items-center gap-1 min-h-11 px-3 rounded-lg text-xs font-medium text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                    >
                      <span>View chat</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </div>

                  <InterruptRequestCard
                    interrupt={approval}
                    sessionId={approval.sessionId}
                    agentName={approval.agentName}
                    linkedToolName={approval.linkedToolName}
                  />
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  )
}

'use client'

import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { Button } from '@/components/common/Button'
import { AgentList, SessionList, Sidebar, SidebarToggle } from '@/components/sidebar'
import type { Agent, PaginatedResult, Session } from '@/lib/api/services'
import { useAuthStore } from '@/lib/store/auth'
import { useChatStore } from '@/lib/store/chat'
import { displayAgentName } from '@/lib/utils/displayAgentName'
import {
  displayConversationName,
  getFirstUserMessageContent,
} from '@/lib/utils/displayConversationName'
import { filterVisibleAgents } from '@/lib/utils/homeDashboard'
import { isAdminUser } from '@/lib/utils/roles'

export interface ChatSidebarProps {
  isOpen: boolean
  onOpen: () => void
  onClose: () => void
  isCollapsed: boolean
  onToggleCollapse: () => void
  sidebarView: 'agents' | 'chats'
  onSidebarViewChange: (view: 'agents' | 'chats') => void
  sessionsData?: PaginatedResult<Session>
  agentsData?: PaginatedResult<Agent>
  isLoadingSessions: boolean
  isLoadingAgents: boolean
  activeSessionId?: string
  activeAgentId?: string
  onNewChat: () => void
}

export function ChatSidebar({
  isOpen,
  onOpen,
  onClose,
  isCollapsed,
  onToggleCollapse,
  sidebarView,
  onSidebarViewChange,
  sessionsData,
  agentsData,
  isLoadingSessions,
  isLoadingAgents,
  activeSessionId,
  activeAgentId,
  onNewChat,
}: ChatSidebarProps) {
  const router = useRouter()
  const user = useAuthStore((state) => state.user)
  const roleIds = useAuthStore((state) => state.roleIds)
  const chatSessionsInStore = useChatStore((state) => state.sessions)
  const isAdmin = isAdminUser(roleIds, user)
  const visibleAgents = filterVisibleAgents(agentsData?.items || [], { includeInternal: isAdmin })

  return (
    <Sidebar
      isOpen={isOpen}
      isCollapsed={isCollapsed}
      onOpen={onOpen}
      onClose={onClose}
      onToggleCollapse={onToggleCollapse}
      header={
        <div className="space-y-4">
          <h1 className="text-xl font-bold text-text-primary">Agent Console</h1>

          <SidebarToggle activeView={sidebarView} onViewChange={onSidebarViewChange} />

          <Button
            variant="primary"
            icon={<Plus size={16} />}
            onClick={() => {
              onClose()
              if (sidebarView === 'chats') {
                onNewChat()
              } else {
                router.push('/agents/new')
              }
            }}
            className="w-full"
          >
            {sidebarView === 'chats' ? 'New Chat' : 'New Agent'}
          </Button>
        </div>
      }
    >
      {sidebarView === 'chats' ? (
        <SessionList
          sessions={(sessionsData?.items || []).map((s) => {
            const sessionAgent = (agentsData?.items || []).find((a) => a.id === s.agentId)
            const extra = s as Session & { agentName?: string; lastMessage?: string }
            const firstUserMsg = getFirstUserMessageContent(chatSessionsInStore[s.id]?.messages)
            const sessionTitle = displayConversationName(s.name, firstUserMsg)
            const candidateLastMessage = extra.lastMessage?.trim()
            return {
              id: s.id,
              sessionTitle,
              agentName: displayAgentName(sessionAgent?.name || extra.agentName, 'Assistant'),
              agentId: s.agentId,
              lastMessage:
                candidateLastMessage &&
                candidateLastMessage !== (s.name || '').trim() &&
                candidateLastMessage !== sessionTitle
                  ? candidateLastMessage
                  : undefined,
              lastActivity: new Date(s.updatedTime || s.createdTime || 0),
            }
          })}
          activeSessionId={activeSessionId}
          isLoading={isLoadingSessions}
          onSessionClick={(clickedSessionId) => {
            onClose()
            router.replace(`/chat?session=${clickedSessionId}`, { scroll: false })
          }}
          onSessionDelete={async (deletedSessionId) => {
            console.log('Delete session:', deletedSessionId)
          }}
          onCreateSession={onNewChat}
        />
      ) : (
        <AgentList
          agents={visibleAgents.map((a) => ({
            id: a.id,
            name: a.name,
            description: a.description,
            avatarUrl: a.avatar,
          }))}
          activeAgentId={activeAgentId}
          isLoading={isLoadingAgents}
          onAgentClick={(selectedAgentId: string) => {
            onClose()
            useChatStore.getState().clearAllSessions()
            router.push(`/chat?agent=${selectedAgentId}`)
          }}
        />
      )}
    </Sidebar>
  )
}

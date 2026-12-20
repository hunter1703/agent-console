'use client'

/**
 * Home Page (Dashboard)
 *
 * Calm, everyday-friendly overview: personal greeting, today's summary cards,
 * and assistants grouped by job with the most helpful assistant first.
 */

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  MessageSquare,
  Plug,
  Plus,
  Sparkles,
} from 'lucide-react'

import { Avatar } from '@/components/common/Avatar'
import { Button } from '@/components/common/Button'
import { Card } from '@/components/common/Card'
import { FriendlyStateCard } from '@/components/common/FriendlyStateCard'
import { PageTransition } from '@/components/common/PageTransition'
import { Skeleton } from '@/components/common/Skeleton'
import { WinCelebration } from '@/components/common/WinCelebration'
import { claimOneTimeCelebration } from '@/lib/utils/celebrations'
import { ENABLE_MEMORY_PANEL, isLiveMemoryApiEnabled, listMemories } from '@/lib/api/memory'
import { listConnections } from '@/lib/api/connections'
import { listAgents, listSessions } from '@/lib/api/services'
import { springPresets } from '@/lib/constants/animations'
import { getAgentDisplayName } from '@/lib/hooks/useAgentInfo'
import { useReducedMotion } from '@/lib/hooks/useReducedMotion'
import { queryKeys } from '@/lib/query/client'
import { useAuthStore } from '@/lib/store/auth'
import { useChatStore } from '@/lib/store/chat'
import { useUIStore } from '@/lib/store/ui'
import { useInterruptStore } from '@/lib/stores/interruptStore'
import { cn } from '@/lib/utils/cn'
import { getAgentColorClasses } from '@/lib/utils/agentColor'
import { getUniqueAgentInitials } from '@/lib/utils/displayAgentName'
import { formatFriendlyError } from '@/lib/utils/friendlyErrors'
import { computeTodaySummary, groupAgentsByJob, isInternalOrTestAgent } from '@/lib/utils/homeDashboard'
import { isAdminUser } from '@/lib/utils/roles'
import { getTimeOfDayGreeting, resolveUserName } from '@/lib/utils/starterPrompts'

export default function DashboardPage() {
  const router = useRouter()
  const setPageTitle = useUIStore(state => state.setPageTitle)
  const { shouldAnimate } = useReducedMotion()
  const user = useAuthStore(state => state.user)
  const roleIds = useAuthStore(state => state.roleIds)
  const isAdmin = isAdminUser(roleIds, user)
  const approvalsWaiting = useInterruptStore(state => state.pendingCount)
  const [celebrateFirstWin, setCelebrateFirstWin] = useState(false)
  const [selectedGroupKey, setSelectedGroupKey] = useState<string>('all')

  useEffect(() => {
    document.title = 'Home - Agent Console'
    setPageTitle('Home')
  }, [setPageTitle])

  const {
    data: agentsData,
    isLoading: isLoadingAgents,
    error: agentsError,
    refetch: refetchAgents,
  } = useQuery({
    queryKey: queryKeys.agents.list(),
    queryFn: () => listAgents(),
    staleTime: 5 * 60 * 1000,
  })

  const { data: sessionsData, isLoading: isLoadingSessions } = useQuery({
    queryKey: queryKeys.sessions.list({ sort: { field: 'updatedTime', order: 'DESC' } }),
    queryFn: () => listSessions({ sort: { field: 'updatedTime', order: 'DESC' } }),
    staleTime: 60 * 1000,
  })

  const { data: connectionsData } = useQuery({
    queryKey: ['connections', 'list'],
    queryFn: () => listConnections(),
    staleTime: 2 * 60 * 1000,
  })

  const showLiveMemories = ENABLE_MEMORY_PANEL && isLiveMemoryApiEnabled()

  const { data: memories = [] } = useQuery({
    queryKey: ['memories', 'list'],
    queryFn: listMemories,
    enabled: showLiveMemories,
    staleTime: 60 * 1000,
  })

  const { orderedAgents, groups } = useMemo(
    () =>
      groupAgentsByJob(agentsData?.items || [], {
        includeInternal: isAdmin,
      }),
    [agentsData, isAdmin]
  )

  const summary = useMemo(
    () =>
      computeTodaySummary({
        sessions: sessionsData?.items || [],
        approvalsWaiting,
        thingsLearned: showLiveMemories ? memories.length : 0,
      }),
    [sessionsData, approvalsWaiting, showLiveMemories, memories.length]
  )

  useEffect(() => {
    if (summary.tasksDone >= 1 && claimOneTimeCelebration('first_task_completed')) {
      setCelebrateFirstWin(true)
    }
  }, [summary.tasksDone])

  const activeGroupKey =
    selectedGroupKey === 'all' || groups.some((g) => g.key === selectedGroupKey)
      ? selectedGroupKey
      : 'all'

  const flattenedAgents = useMemo(() => {
    const entries = groups.flatMap((group) =>
      group.agents.map((agent) => ({
        agent,
        groupKey: group.key,
        groupLabel: group.label,
      }))
    )
    return activeGroupKey === 'all'
      ? entries
      : entries.filter((entry) => entry.groupKey === activeGroupKey)
  }, [groups, activeGroupKey])

  const userName = resolveUserName(user)
  const greeting = getTimeOfDayGreeting(userName)
  const topAgent = orderedAgents[0]
  const topAgentId = topAgent?.id
  const initialsById = useMemo(() => getUniqueAgentInitials(orderedAgents), [orderedAgents])
  const hasAnySession = (sessionsData?.items?.length ?? 0) > 0
  const hasAnyConnection = (connectionsData?.items?.length ?? 0) > 0
  const showGetStartedCard = !isLoadingSessions && !hasAnySession

  const handleAgentClick = (agentId: string) => {
    useChatStore.getState().clearAllSessions()
    router.push(`/chat?agent=${agentId}`)
  }

  const getStartedSteps = [
    {
      stepNumber: 1,
      title: 'Connect an app',
      description: 'Link Gmail, Google Calendar, or Instagram.',
      done: hasAnyConnection,
      icon: Plug,
      onClick: () => router.push('/connections/new'),
    },
    {
      stepNumber: 2,
      title: 'Have your first chat',
      description: topAgent
        ? `Say hello to ${getAgentDisplayName(topAgent)}.`
        : 'Open your top-pick assistant.',
      done: hasAnySession,
      icon: MessageSquare,
      onClick: () => (topAgentId ? handleAgentClick(topAgentId) : router.push('/chat')),
    },
    {
      stepNumber: 3,
      title: 'See what your assistant remembers',
      description: 'Review details saved from your chats.',
      done: false,
      icon: Sparkles,
      onClick: () => router.push('/memory'),
    },
  ]

  const summaryCards = [
    {
      label: 'Chats handled today',
      value: summary.chatsHandled,
      icon: MessageSquare,
      href: '/sessions',
      tone: 'text-primary bg-primary/10',
    },
    {
      label: 'Tasks done',
      value: summary.tasksDone,
      icon: CheckCircle2,
      href: '/sessions',
      tone: 'text-success bg-success/10',
    },
    {
      label: 'Approvals waiting',
      value: summary.approvalsWaiting,
      icon: Clock,
      href: '/approvals',
      tone:
        summary.approvalsWaiting > 0
          ? 'text-warning bg-warning/15'
          : 'text-text-secondary bg-surface-hover',
    },
    ...(showLiveMemories
      ? [
          {
            label: 'Things learned',
            value: summary.thingsLearned,
            icon: Sparkles,
            href: '/memory',
            tone: 'text-info bg-info/10',
          },
        ]
      : []),
  ]

  return (
    <PageTransition pageKey="dashboard">
      <WinCelebration active={celebrateFirstWin} onComplete={() => setCelebrateFirstWin(false)} />
      <div className="min-h-full bg-background">
        <div className="max-w-6xl mx-auto w-full px-4 md:px-6 py-8 space-y-10">
          {/* Greeting */}
          <section>
            <p className="text-sm font-medium text-amber-700 dark:text-primary mb-1">{greeting}</p>
            <h1 className="text-3xl font-bold text-text-primary">Here&apos;s your day</h1>
            <p className="text-text-secondary mt-1">
              Check what happened today or tap an assistant to get started.
            </p>
          </section>

          {/* Today's Summary Cards or Get Started */}
          <section aria-label={showGetStartedCard ? 'Get started' : 'Today summary'}>
            {showGetStartedCard ? (
              <Card
                data-testid="get-started-card"
                className="p-5 md:p-6 border border-border-subtle bg-surface"
              >
                <div className="mb-4">
                  <h2 className="text-lg font-semibold text-text-primary">Get started</h2>
                  <p className="text-sm text-text-secondary mt-0.5">
                    Three quick steps to put your assistants to work.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {getStartedSteps.map((step) => {
                    const StepIcon = step.icon
                    return (
                      <button
                        key={step.title}
                        type="button"
                        onClick={step.onClick}
                        className={cn(
                          'text-left rounded-xl border p-4 min-h-11 transition-colors cursor-pointer flex items-start gap-3',
                          step.done
                            ? 'border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10'
                            : 'border-border-subtle bg-background hover:border-border-medium hover:bg-surface-hover'
                        )}
                      >
                        <span
                          aria-label={step.done ? 'Completed' : `Step ${step.stepNumber}`}
                          className={cn(
                            'w-7 h-7 rounded-full flex-shrink-0 inline-flex items-center justify-center text-xs font-bold border mt-0.5',
                            step.done
                              ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:bg-emerald-400/20 dark:text-emerald-300 dark:border-emerald-400/40'
                              : 'bg-amber-500/15 text-amber-800 border-amber-500/30 dark:bg-primary/15 dark:text-primary dark:border-primary/40'
                          )}
                        >
                          {step.done ? <Check size={14} aria-hidden="true" /> : step.stepNumber}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'text-sm font-semibold text-text-primary',
                                step.done && 'line-through text-text-secondary'
                              )}
                            >
                              {step.title}
                            </span>
                            <StepIcon
                              size={15}
                              className="text-text-tertiary flex-shrink-0"
                              aria-hidden="true"
                            />
                          </div>
                          <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                            {step.done ? 'Done' : step.description}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </Card>
            ) : (
              <div
                className={cn(
                  'grid gap-3 md:gap-4',
                  summaryCards.length === 4 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'
                )}
              >
                {summaryCards.map((card) => {
                  const Icon = card.icon
                  return (
                    <button
                      key={card.label}
                      type="button"
                      onClick={() => router.push(card.href)}
                      className="text-left rounded-2xl border border-border-subtle bg-surface p-4 hover:border-border-medium hover:bg-surface-hover transition-colors cursor-pointer min-h-11"
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span
                          className={cn(
                            'w-9 h-9 rounded-xl inline-flex items-center justify-center',
                            card.tone
                          )}
                        >
                          <Icon size={18} aria-hidden="true" />
                        </span>
                      </div>
                      <div className="text-2xl font-bold text-text-primary tabular-nums">
                        {card.value}
                      </div>
                      <div className="text-xs font-medium text-text-secondary mt-0.5">
                        {card.label}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          {/* Assistants Grouped by Job */}
          <section aria-labelledby="assistants-heading" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="assistants-heading" className="text-2xl font-semibold text-text-primary">
                  Your Assistants
                </h2>
                <p className="text-sm text-text-tertiary mt-0.5">
                  {orderedAgents.length}{' '}
                  {orderedAgents.length === 1 ? 'assistant ready' : 'assistants ready'}
                </p>
              </div>
              {isAdmin && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Plus size={16} />}
                  onClick={() => router.push('/agents/new')}
                  className="min-h-11"
                >
                  New Assistant
                </Button>
              )}
            </div>

            {isLoadingAgents ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[...Array(6)].map((_, i) => (
                  <Card key={i} className="p-5 space-y-3">
                    <div className="flex items-center gap-3">
                      <Skeleton className="w-11 h-11 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="h-3 w-40" />
                      </div>
                    </div>
                    <Skeleton className="h-10 w-full rounded-xl" />
                  </Card>
                ))}
              </div>
            ) : agentsError ? (
              (() => {
                const friendly = formatFriendlyError(agentsError, 'your assistants')
                return (
                  <FriendlyStateCard
                    variant="error"
                    title={friendly.title}
                    description={friendly.message}
                    actionLabel={friendly.actionLabel}
                    onAction={() =>
                      friendly.actionHref ? router.push(friendly.actionHref) : refetchAgents()
                    }
                  />
                )
              })()
            ) : groups.length === 0 ? (
              <FriendlyStateCard
                testId="empty-agents"
                icon={<Bot size={44} className="mx-auto text-primary mb-4" aria-hidden="true" />}
                title="Set up your first assistant"
                description="Create a helpful assistant to answer questions, draft messages, and manage daily tasks."
                actionLabel="Create Assistant"
                onAction={() => router.push('/agents/new')}
              />
            ) : (
              <div className="space-y-4">
                {groups.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter assistants by job">
                    <button
                      type="button"
                      onClick={() => setSelectedGroupKey('all')}
                      className={cn(
                        'min-h-11 px-3.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer border',
                        activeGroupKey === 'all'
                          ? 'bg-primary/15 text-text-primary border-primary/40 dark:bg-amber-400/20 dark:text-amber-100 dark:border-amber-300/40'
                          : 'bg-surface text-text-secondary border-border-subtle hover:border-border-medium hover:text-text-primary'
                      )}
                      aria-pressed={activeGroupKey === 'all'}
                    >
                      All ({orderedAgents.length})
                    </button>
                    {groups.map((group) => {
                      const selected = activeGroupKey === group.key
                      return (
                        <button
                          key={group.key}
                          type="button"
                          onClick={() => setSelectedGroupKey(group.key)}
                          className={cn(
                            'min-h-11 px-3.5 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer border',
                            selected
                              ? 'bg-primary/15 text-text-primary border-primary/40 dark:bg-amber-400/20 dark:text-amber-100 dark:border-amber-300/40'
                              : 'bg-surface text-text-secondary border-border-subtle hover:border-border-medium hover:text-text-primary'
                          )}
                          aria-pressed={selected}
                        >
                          {group.label}
                        </button>
                      )
                    })}
                  </div>
                )}

                <div
                  data-testid="assistants-grid"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                >
                  {flattenedAgents.map(({ agent, groupLabel }) => {
                    const displayName = getAgentDisplayName(agent)
                    const isTop = agent.id === topAgentId
                    const isInternal = isInternalOrTestAgent(agent)

                    return (
                      <motion.div
                        key={agent.id}
                        whileHover={shouldAnimate ? { y: -2 } : undefined}
                        transition={shouldAnimate ? springPresets.snappy : { duration: 0 }}
                        data-testid="agent-card"
                      >
                        <Card
                          className={cn(
                            'p-5 h-full flex flex-col justify-between gap-4 border transition-colors',
                            isTop
                              ? 'border-amber-400/70 dark:border-amber-300/60 bg-surface'
                              : 'border-border-subtle hover:border-border-medium'
                          )}
                        >
                          <div>
                            <div className="flex items-start gap-3 mb-3">
                              <Avatar
                                src={agent.avatar}
                                name={displayName}
                                initials={initialsById[agent.id]}
                                colorClassName={getAgentColorClasses(agent.id || displayName).avatarClass}
                                size="md"
                                variant="agent"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="text-base font-semibold text-text-primary truncate">
                                    {displayName}
                                  </h4>
                                  {isTop && (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-400/20 dark:text-amber-100 dark:border-amber-300/40">
                                      Top pick
                                    </span>
                                  )}
                                  {isInternal && (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 text-stone-700 border border-stone-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700">
                                      Internal
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] font-medium text-text-tertiary mt-0.5">
                                  {groupLabel}
                                </p>
                                <p className="text-sm text-text-secondary mt-1.5 line-clamp-3 leading-relaxed">
                                  {agent.description?.trim() || 'Ready to help with your daily tasks.'}
                                </p>
                              </div>
                            </div>
                          </div>

                          <Button
                            onClick={() => handleAgentClick(agent.id)}
                            className="w-full min-h-11 justify-between"
                            icon={<ArrowRight size={16} />}
                            iconPosition="right"
                          >
                            Chat with {displayName}
                          </Button>
                        </Card>
                      </motion.div>
                    )
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </PageTransition>
  )
}

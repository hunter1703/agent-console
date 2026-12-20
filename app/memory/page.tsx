'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Sparkles, Trash2 } from 'lucide-react'
import { Card } from '@/components/common/Card'
import { FriendlyStateCard } from '@/components/common/FriendlyStateCard'
import { PageTransition } from '@/components/common/PageTransition'
import { Skeleton } from '@/components/common/Skeleton'
import {
  ENABLE_MEMORY_API,
  ENABLE_MEMORY_PANEL,
  forgetMemory,
  listMemories,
  type MemoryFact,
} from '@/lib/api/memory'
import { useDialogs, useToasts, useUIStore } from '@/lib/store/ui'
import { formatFriendlyError } from '@/lib/utils/friendlyErrors'
import { formatRelativeTime } from '@/lib/utils/formatDate'

interface ForgetReceipt {
  id: string
  fact: string
  forgottenAt: string
}

export default function MemoryPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const setPageTitle = useUIStore(state => state.setPageTitle)
  const { confirm } = useDialogs()
  const { error: showError } = useToasts()
  const [receipt, setReceipt] = useState<ForgetReceipt | null>(null)

  useEffect(() => {
    document.title = 'Memory - Agent Console'
    setPageTitle('Memory')
  }, [setPageTitle])

  const {
    data: memories = [],
    isLoading,
    error: loadError,
    refetch,
  } = useQuery({
    queryKey: ['memories', 'list'],
    queryFn: listMemories,
    enabled: ENABLE_MEMORY_PANEL,
    staleTime: 30 * 1000,
  })

  const forgetMutation = useMutation({
    mutationFn: (item: MemoryFact) => forgetMemory(item.id),
    onSuccess: (_data, item) => {
      queryClient.setQueryData<MemoryFact[]>(['memories', 'list'], (prev = []) =>
        prev.filter(m => m.id !== item.id)
      )
      setReceipt({
        id: item.id,
        fact: item.fact,
        forgottenAt: new Date().toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
        }),
      })
    },
    onError: (err) => {
      const friendly = formatFriendlyError(err, 'that memory')
      showError(friendly.title, friendly.message)
    },
  })

  const groupedMemories = useMemo(() => {
    const groups = new Map<string, MemoryFact[]>()
    for (const item of memories) {
      const subject = item.subject?.trim() || 'General'
      const existing = groups.get(subject) || []
      existing.push(item)
      groups.set(subject, existing)
    }
    return Array.from(groups.entries())
  }, [memories])

  const handleRequestForget = (item: MemoryFact) => {
    confirm(
      'Forget this detail?',
      `Your assistants will stop using "${item.fact}". You can always mention it again later.`,
      () => {
        forgetMutation.mutate(item)
      }
    )
  }

  return (
    <PageTransition pageKey="memory">
      <div className="min-h-full bg-background">
        <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
          <div className="mb-8">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <h1 className="text-3xl font-bold text-text-primary">
                What I remember about you
              </h1>
              {ENABLE_MEMORY_PANEL && !ENABLE_MEMORY_API && (
                <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/15 text-amber-800 dark:bg-primary/15 dark:text-primary">
                  Sample preview
                </span>
              )}
            </div>
            <p className="text-text-secondary">
              Details your assistants keep handy so you do not have to repeat yourself. You can
              remove anything anytime.
            </p>
          </div>

          {receipt && (
            <div
              role="status"
              data-testid="forget-receipt"
              className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-text-primary"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={18} className="text-success flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-medium">Forgotten and removed</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Removed &ldquo;{receipt.fact}&rdquo; at {receipt.forgottenAt}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="min-h-11 px-3 rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface/60 transition-colors cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {!ENABLE_MEMORY_PANEL ? (
            <FriendlyStateCard
              icon={<Sparkles size={40} className="mx-auto text-primary mb-3" aria-hidden="true" />}
              title="Memory is turned off"
              description="Turn on memory preview or connect the memory service to manage what assistants remember."
              actionLabel="Back to Home"
              onAction={() => router.push('/dashboard')}
            />
          ) : isLoading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, idx) => (
                <Card key={idx} className="p-5 space-y-3">
                  <Skeleton className="h-5 w-36" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                </Card>
              ))}
            </div>
          ) : loadError ? (
            (() => {
              const friendly = formatFriendlyError(loadError, 'your saved memories')
              return (
                <FriendlyStateCard
                  variant="error"
                  title={friendly.title}
                  description={friendly.message}
                  actionLabel={friendly.actionLabel}
                  onAction={() =>
                    friendly.actionHref ? router.push(friendly.actionHref) : refetch()
                  }
                />
              )
            })()
          ) : groupedMemories.length === 0 ? (
            <FriendlyStateCard
              icon={<Sparkles size={40} className="mx-auto text-primary mb-3" aria-hidden="true" />}
              title="Nothing saved yet"
              description="As you chat, helpful preferences will appear here for you to review or forget anytime."
              actionLabel="Start a chat"
              onAction={() => router.push('/chat')}
            />
          ) : (
            <div className="space-y-6">
              {groupedMemories.map(([subject, items]) => (
                <section key={subject} aria-labelledby={`subject-${subject}`}>
                  <h2
                    id={`subject-${subject}`}
                    className="text-sm font-semibold uppercase tracking-wide text-text-tertiary mb-3"
                  >
                    {subject}
                  </h2>
                  <Card className="divide-y divide-border-subtle">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-text-primary leading-relaxed">
                            {item.fact}
                          </p>
                          <p className="text-xs text-text-tertiary mt-1">
                            From {item.source} • {formatRelativeTime(new Date(item.createdAt))}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRequestForget(item)}
                          disabled={forgetMutation.isPending}
                          aria-label={`Forget: ${item.fact}`}
                          className="inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-lg border border-border-medium text-xs font-medium text-text-secondary hover:text-error hover:border-error/40 hover:bg-error/10 transition-colors cursor-pointer flex-shrink-0"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          <span>Forget</span>
                        </button>
                      </div>
                    ))}
                  </Card>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  )
}

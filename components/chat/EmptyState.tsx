'use client'

/**
 * Chat Empty State Component
 *
 * Warm start screen with a personal time-of-day greeting, agent identity,
 * and 3 starter prompts tailored to the active assistant.
 */

import { motion } from 'framer-motion'
import {
  Briefcase,
  Code,
  Compass,
  HelpCircle,
  MessageSquare,
  PenLine,
  Sparkles,
} from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import type { Agent } from '@/lib/api/types'
import { springPresets } from '@/lib/constants/animations'
import { getAgentDisplayName } from '@/lib/hooks/useAgentInfo'
import { useReducedMotion } from '@/lib/hooks/useReducedMotion'
import { useAuthStore } from '@/lib/store/auth'
import { cn } from '@/lib/utils'
import { getAgentColorClasses } from '@/lib/utils/agentColor'
import { getAgentInitials } from '@/lib/utils/displayAgentName'
import {
  getAgentStarterPrompts,
  getTimeOfDayGreeting,
  resolveUserName,
  type StarterPromptCategory,
} from '@/lib/utils/starterPrompts'

export interface EmptyStateProps {
  agent?: Partial<Agent> | null
  userName?: string | null
  onPromptClick?: (prompt: string) => void
  className?: string
}

const CATEGORY_ICONS: Record<StarterPromptCategory, typeof Sparkles> = {
  coding: Code,
  marketing: Sparkles,
  productivity: Briefcase,
  research: Compass,
  writing: PenLine,
  support: HelpCircle,
  general: MessageSquare,
}

export function EmptyState({
  agent,
  userName,
  onPromptClick,
  className,
}: EmptyStateProps) {
  const { shouldAnimate } = useReducedMotion()
  const authUser = useAuthStore(state => state.user)
  const resolvedUserName =
    (typeof userName === 'string' && userName.trim() ? userName : null) ??
    resolveUserName(authUser)

  const greeting = getTimeOfDayGreeting(resolvedUserName)
  const agentName = agent?.name ? getAgentDisplayName(agent as Pick<Agent, 'id' | 'name' | 'displayName'>) : 'Your Assistant'
  const agentRole = agent?.description?.trim() || 'Ready to help with whatever you need today'
  const prompts = getAgentStarterPrompts(agent)

  return (
    <motion.div
      initial={shouldAnimate ? { opacity: 0, scale: 0.98 } : false}
      animate={{ opacity: 1, scale: 1 }}
      transition={shouldAnimate ? springPresets.default : { duration: 0 }}
      data-testid="empty-chat"
      className={cn(
        'flex flex-col items-center justify-center',
        'text-center max-w-lg mx-auto w-full',
        'py-8 md:py-12 px-2',
        className
      )}
    >
      {/* Agent Avatar + Warm Greeting */}
      <motion.div
        initial={shouldAnimate ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={shouldAnimate ? springPresets.snappy : { duration: 0 }}
        className="mb-4"
      >
        <Avatar
          src={agent?.avatar}
          name={agentName}
          initials={getAgentInitials(agentName)}
          colorClassName={getAgentColorClasses(agent?.id || agentName).avatarClass}
          size="lg"
          variant="agent"
          className="mx-auto shadow-md"
        />
      </motion.div>

      <p className="text-sm font-medium text-amber-700 dark:text-primary mb-1">{greeting}</p>

      <h2 className="text-2xl font-semibold text-text-primary mb-2">{agentName}</h2>

      <p className="text-sm text-text-secondary mb-8 max-w-md leading-relaxed">{agentRole}</p>

      {/* 3 Agent-Tailored Starter Prompts */}
      <div className="w-full space-y-3">
        {prompts.map((item, index) => {
          const Icon = CATEGORY_ICONS[item.category] ?? Sparkles
          return (
            <motion.button
              key={item.text}
              type="button"
              initial={shouldAnimate ? { opacity: 0, y: 8 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={
                shouldAnimate
                  ? { ...springPresets.snappy, delay: 0.08 + index * 0.05 }
                  : { duration: 0 }
              }
              whileHover={shouldAnimate ? { scale: 1.01, x: 2 } : undefined}
              whileTap={shouldAnimate ? { scale: 0.99 } : undefined}
              onClick={() => onPromptClick?.(item.prompt)}
              data-testid="suggested-prompt"
              className={cn(
                'w-full min-h-11 flex items-center gap-3',
                'p-4 rounded-xl',
                'bg-surface border border-border-subtle',
                'text-left',
                'hover:bg-surface-hover hover:border-border-medium hover:shadow-sm',
                'transition-colors duration-200',
                'cursor-pointer group'
              )}
            >
              <span className="flex-shrink-0 w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className="text-sm font-medium text-text-primary group-hover:text-primary transition-colors">
                {item.text}
              </span>
            </motion.button>
          )
        })}
      </div>
    </motion.div>
  )
}

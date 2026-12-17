'use client'

import { useState, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, ChevronDown, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import type { FriendlyProgressSummary } from '@/lib/utils/friendlyProgress'

export interface PlainProgressCardProps {
  summary: FriendlyProgressSummary
  children: ReactNode
  defaultExpanded?: boolean
  className?: string
}

/**
 * Wraps a detailed tool or plan card behind a single plain-English progress line
 * and a "Show details" disclosure button so everyday users aren't overwhelmed
 * by technical parameters or raw payloads.
 */
export function PlainProgressCard({
  summary,
  children,
  defaultExpanded = false,
  className,
}: PlainProgressCardProps) {
  const [showDetails, setShowDetails] = useState(defaultExpanded)

  return (
    <div
      className={cn(
        'rounded-xl border border-border-subtle bg-surface/70 px-4 py-3',
        className
      )}
      data-testid="plain-progress-card"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {summary.status === 'running' ? (
            <Loader2
              size={16}
              className="text-primary animate-spin flex-shrink-0"
              aria-hidden="true"
            />
          ) : summary.status === 'failed' ? (
            <AlertCircle
              size={16}
              className="text-error flex-shrink-0"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              size={16}
              className="text-success flex-shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="text-sm font-medium text-text-primary truncate">
            {summary.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowDetails(prev => !prev)}
          aria-expanded={showDetails}
          className="inline-flex items-center gap-1 min-h-11 px-2.5 rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors flex-shrink-0 cursor-pointer"
        >
          <span>{showDetails ? 'Hide details' : 'Show details'}</span>
          <ChevronDown
            size={14}
            className={cn('transition-transform duration-200', showDetails && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      </div>

      {showDetails && (
        <div className="mt-3 pt-3 border-t border-border-subtle">
          {children}
        </div>
      )}
    </div>
  )
}

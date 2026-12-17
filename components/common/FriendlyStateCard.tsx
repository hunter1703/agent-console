'use client'

import type { ReactNode } from 'react'
import { AlertCircle, Inbox } from 'lucide-react'
import { Button } from '@/components/common/Button'
import { Card } from '@/components/common/Card'
import { cn } from '@/lib/utils/cn'

export interface FriendlyStateCardProps {
  variant?: 'error' | 'empty'
  icon?: ReactNode
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  secondaryActionLabel?: string
  onSecondaryAction?: () => void
  className?: string
  testId?: string
}

/**
 * Consistent, plain-English card for error and empty states across pages.
 * Always pairs a clear explanation with at least one helpful next step.
 */
export function FriendlyStateCard({
  variant = 'empty',
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className,
  testId,
}: FriendlyStateCardProps) {
  const defaultIcon =
    variant === 'error' ? (
      <AlertCircle size={40} className="mx-auto text-error mb-4" aria-hidden="true" />
    ) : (
      <Inbox size={44} className="mx-auto text-text-tertiary mb-4" aria-hidden="true" />
    )

  return (
    <Card
      className={cn('p-8 md:p-10 text-center flex items-center justify-center', className)}
      data-testid={testId}
    >
      <div className="max-w-md mx-auto">
        {icon ?? defaultIcon}
        <h2 className="text-xl font-semibold text-text-primary mb-2">{title}</h2>
        <p className="text-sm text-text-secondary mb-6 leading-relaxed">{description}</p>
        {(actionLabel || secondaryActionLabel) && (
          <div className="flex flex-wrap items-center justify-center gap-3">
            {actionLabel && onAction && (
              <Button onClick={onAction} className="min-h-11">
                {actionLabel}
              </Button>
            )}
            {secondaryActionLabel && onSecondaryAction && (
              <Button variant="ghost" onClick={onSecondaryAction} className="min-h-11">
                {secondaryActionLabel}
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}

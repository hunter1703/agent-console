'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, X, Loader2, Pencil } from 'lucide-react'
import { useReducedMotion } from '@/lib/hooks/useReducedMotion'
import { springPresets } from '@/lib/constants/animations'

interface BinaryDecisionInputProps {
  onConfirm: () => void | Promise<void>
  onReject: () => void | Promise<void>
  onEdit?: () => void
  disabled?: boolean
  isAnswered?: boolean
  wasConfirmed?: boolean
}

export function BinaryDecisionInput({
  onConfirm,
  onReject,
  onEdit,
  disabled = false,
  isAnswered = false,
  wasConfirmed,
}: BinaryDecisionInputProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [clickedButton, setClickedButton] = useState<'confirm' | 'reject' | null>(null)
  const { shouldAnimate } = useReducedMotion()

  const handleConfirm = async () => {
    setIsSubmitting(true)
    setClickedButton('confirm')
    try {
      await onConfirm()
    } finally {
      setIsSubmitting(false)
      setClickedButton(null)
    }
  }

  const handleReject = async () => {
    setIsSubmitting(true)
    setClickedButton('reject')
    try {
      await onReject()
    } finally {
      setIsSubmitting(false)
      setClickedButton(null)
    }
  }

  if (isAnswered) {
    return (
      <div className="flex gap-2">
        {wasConfirmed ? (
          <motion.div
            initial={shouldAnimate ? { opacity: 0, scale: 0.96 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={shouldAnimate ? springPresets.snappy : { duration: 0 }}
            className="flex-1 min-h-11 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-success/10 text-success text-sm font-medium"
          >
            <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
            <span>Yes — Approved</span>
          </motion.div>
        ) : (
          <motion.div
            initial={shouldAnimate ? { opacity: 0, scale: 0.96 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={shouldAnimate ? springPresets.snappy : { duration: 0 }}
            className="flex-1 min-h-11 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-surface-hover text-text-secondary text-sm font-medium"
          >
            <X className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
            <span>No — Declined</span>
          </motion.div>
        )}
      </div>
    )
  }

  const tapScale = shouldAnimate ? { scale: 0.98 } : undefined
  const hoverScale = shouldAnimate ? { scale: 1.01 } : undefined

  return (
    <div className="flex flex-wrap gap-2">
      <motion.button
        type="button"
        onClick={handleConfirm}
        disabled={disabled || isSubmitting}
        whileHover={hoverScale}
        whileTap={tapScale}
        className="flex-1 min-w-20 min-h-11 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-text-inverse text-sm font-semibold shadow-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
        {isSubmitting && clickedButton === 'confirm' ? (
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        ) : (
          <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
        )}
        <span>Yes</span>
      </motion.button>

      {onEdit && (
        <motion.button
          type="button"
          onClick={onEdit}
          disabled={disabled || isSubmitting}
          whileHover={hoverScale}
          whileTap={tapScale}
          className="flex-1 min-w-20 min-h-11 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-surface hover:bg-surface-hover border border-border-medium text-text-primary text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <Pencil className="w-4 h-4" aria-hidden="true" />
          <span>Edit</span>
        </motion.button>
      )}

      <motion.button
        type="button"
        onClick={handleReject}
        disabled={disabled || isSubmitting}
        whileHover={hoverScale}
        whileTap={tapScale}
        className="flex-1 min-w-20 min-h-11 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-surface hover:bg-error/10 border border-border-medium hover:border-error/40 text-text-secondary hover:text-error text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
        {isSubmitting && clickedButton === 'reject' ? (
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        ) : (
          <X className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
        )}
        <span>No</span>
      </motion.button>
    </div>
  )
}

'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Copy,
  Languages,
  Minimize2,
  RotateCcw,
  Share2,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export type TranslateLanguage = 'Hindi' | 'Gujarati'

export interface AnswerActionsProps {
  messageId: string
  content: string
  onCopy?: () => void
  onTryAgain?: () => void | Promise<void>
  onFollowUp?: (prompt: string) => void
  followUpDisabled?: boolean
  className?: string
}

/**
 * Shares an answer using the Web Share API when supported, falling back to
 * a WhatsApp share URL.
 */
export async function shareAnswerText(text: string): Promise<'shared' | 'whatsapp' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return 'cancelled'
      }
      // Fall through to WhatsApp link if Web Share rejects
    }
  }

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`
  if (typeof window !== 'undefined') {
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer')
  }
  return 'whatsapp'
}

export function AnswerActions({
  messageId,
  content,
  onCopy,
  onTryAgain,
  onFollowUp,
  followUpDisabled = false,
  className,
}: AnswerActionsProps) {
  const [isCopied, setIsCopied] = useState(false)
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null)
  const [translateOpen, setTranslateOpen] = useState(false)
  const [confirmTryAgain, setConfirmTryAgain] = useState(false)
  const translateContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!translateOpen) return

    const handleOutside = (event: MouseEvent) => {
      if (
        translateContainerRef.current &&
        !translateContainerRef.current.contains(event.target as Node)
      ) {
        setTranslateOpen(false)
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTranslateOpen(false)
      }
    }

    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [translateOpen])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content)
      onCopy?.()
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy answer:', err)
    }
  }

  const handleShare = async () => {
    await shareAnswerText(content)
  }

  const handleMakeShorter = () => {
    if (followUpDisabled) return
    onFollowUp?.('Please make your last answer shorter and simpler.')
  }

  const handleTranslate = (language: TranslateLanguage) => {
    if (followUpDisabled) return
    setTranslateOpen(false)
    onFollowUp?.(`Please translate your last answer into ${language}.`)
  }

  const handleFeedback = (next: 'up' | 'down') => {
    setFeedback(prev => (prev === next ? null : next))
  }

  const actionButtonClass =
    'inline-flex items-center gap-1.5 min-h-11 px-3 rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover border border-transparent hover:border-border-subtle transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'

  return (
    <div
      className={cn('flex flex-wrap items-center gap-1.5 mt-3', className)}
      data-testid={`answer-actions-${messageId}`}
    >
      <button
        type="button"
        onClick={handleCopy}
        aria-label={isCopied ? 'Copied answer' : 'Copy answer'}
        className={cn(actionButtonClass, isCopied && 'text-success bg-success/10')}
      >
        {isCopied ? (
          <Check size={14} aria-hidden="true" />
        ) : (
          <Copy size={14} aria-hidden="true" />
        )}
        <span>{isCopied ? 'Copied' : 'Copy'}</span>
      </button>

      <button
        type="button"
        onClick={handleShare}
        aria-label="Share answer"
        className={actionButtonClass}
      >
        <Share2 size={14} aria-hidden="true" />
        <span>Share</span>
      </button>

      {onTryAgain &&
        (confirmTryAgain && !followUpDisabled ? (
          <div
            role="group"
            aria-label="Confirm replacing answer"
            className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/50 bg-amber-50/90 px-2.5 py-1 text-xs text-amber-950 dark:border-amber-400/35 dark:bg-amber-950/35 dark:text-amber-100"
          >
            <span className="font-medium">Replace this answer with a new one?</span>
            <button
              type="button"
              onClick={() => {
                setConfirmTryAgain(false)
                void onTryAgain()
              }}
              className="min-h-11 sm:min-h-7 px-2.5 py-0.5 rounded-md bg-amber-500 text-stone-950 font-semibold hover:bg-amber-400 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-colors cursor-pointer"
            >
              Yes, replace
            </button>
            <button
              type="button"
              onClick={() => setConfirmTryAgain(false)}
              className="min-h-11 sm:min-h-7 px-2 py-0.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (!followUpDisabled) setConfirmTryAgain(true)
            }}
            disabled={followUpDisabled}
            aria-disabled={followUpDisabled || undefined}
            title={followUpDisabled ? 'Please wait for the current answer' : undefined}
            aria-label="Try again"
            className={actionButtonClass}
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Try again</span>
          </button>
        ))}

      {onFollowUp && (
        <>
          <button
            type="button"
            onClick={handleMakeShorter}
            disabled={followUpDisabled}
            aria-disabled={followUpDisabled || undefined}
            title={followUpDisabled ? 'Please wait for the current answer' : undefined}
            aria-label="Make shorter"
            className={actionButtonClass}
          >
            <Minimize2 size={14} aria-hidden="true" />
            <span>Make shorter</span>
          </button>

          <div ref={translateContainerRef} className="relative">
            <button
              type="button"
              onClick={() => {
                if (!followUpDisabled) setTranslateOpen(prev => !prev)
              }}
              disabled={followUpDisabled}
              aria-disabled={followUpDisabled || undefined}
              title={followUpDisabled ? 'Please wait for the current answer' : undefined}
              aria-expanded={translateOpen && !followUpDisabled}
              aria-haspopup="menu"
              aria-label="Translate answer"
              className={actionButtonClass}
            >
              <Languages size={14} aria-hidden="true" />
              <span>Translate</span>
              <ChevronDown
                size={12}
                className={cn('transition-transform duration-150', translateOpen && !followUpDisabled && 'rotate-180')}
                aria-hidden="true"
              />
            </button>

            {translateOpen && !followUpDisabled && (
              <div
                role="menu"
                aria-label="Choose translation language"
                className="absolute left-0 bottom-full mb-1 z-30 min-w-36 rounded-xl border border-border-subtle bg-surface p-1 shadow-lg"
              >
                {(['Hindi', 'Gujarati'] as const).map((language) => (
                  <button
                    key={language}
                    type="button"
                    role="menuitem"
                    onClick={() => handleTranslate(language)}
                    className="w-full min-h-11 px-3 py-2 text-left text-xs font-medium text-text-primary hover:bg-surface-hover rounded-lg transition-colors cursor-pointer"
                  >
                    {language}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <div className="flex items-center gap-1 ml-auto">
        <button
          type="button"
          onClick={() => handleFeedback('up')}
          aria-pressed={feedback === 'up'}
          aria-label="Helpful"
          className={cn(
            'min-w-11 min-h-11 flex items-center justify-center rounded-lg transition-colors cursor-pointer',
            feedback === 'up'
              ? 'text-success bg-success/10'
              : 'text-text-tertiary hover:text-text-primary hover:bg-surface-hover'
          )}
        >
          <ThumbsUp size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => handleFeedback('down')}
          aria-pressed={feedback === 'down'}
          aria-label="Not helpful"
          className={cn(
            'min-w-11 min-h-11 flex items-center justify-center rounded-lg transition-colors cursor-pointer',
            feedback === 'down'
              ? 'text-error bg-error/10'
              : 'text-text-tertiary hover:text-text-primary hover:bg-surface-hover'
          )}
        >
          <ThumbsDown size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

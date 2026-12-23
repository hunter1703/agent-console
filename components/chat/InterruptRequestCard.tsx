'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { AlertCircle, ChevronDown } from 'lucide-react'
import { format } from 'date-fns'
import { useState, memo } from 'react'
import type { InterruptRequest } from '@/types/interrupt'
import { BinaryDecisionInput } from './BinaryDecisionInput'
import { MultipleChoiceInput } from './MultipleChoiceInput'
import { TextInterruptInput } from './TextInterruptInput'
import { LinkedToolCall } from './LinkedToolCall'
import { useInterruptStore } from '@/lib/stores/interruptStore'
import { useChatStore } from '@/lib/store/chat'
import { submitInterruptResponse } from '@/lib/api/interrupts'
import { formatFriendlyApprovalQuestion } from '@/lib/utils/friendlyApprovals'
import { cn } from '@/lib/utils'

interface InterruptRequestCardProps {
  interrupt: InterruptRequest
  linkedToolName?: string
  linkedToolColor?: string
  sessionId?: string // Absent in demo mode
  agentName?: string // Display name of the agent that requested interrupt
  onEditSubmit?: (interrupt: InterruptRequest, editNote: string) => void | Promise<void>
}

function InterruptRequestCardComponent({
  interrupt,
  linkedToolName,
  linkedToolColor,
  sessionId,
  agentName,
  onEditSubmit,
}: InterruptRequestCardProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editNote, setEditNote] = useState('')
  const [showRawDetails, setShowRawDetails] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const updateInterrupt = useInterruptStore((state) => state.updateInterrupt)

  const isPending = interrupt.status === 'pending'
  const isResolved = interrupt.status === 'resolved'
  const friendlyCopy = formatFriendlyApprovalQuestion(interrupt.question, linkedToolName)
  const childSessionId =
    interrupt.childSessionId ||
    (interrupt.sessionId && sessionId && interrupt.sessionId !== sessionId
      ? interrupt.sessionId
      : undefined)

  const sendInterruptResponse = (payload: Parameters<typeof submitInterruptResponse>[2]) =>
    childSessionId
      ? submitInterruptResponse(sessionId!, interrupt.id, payload, childSessionId)
      : submitInterruptResponse(sessionId!, interrupt.id, payload)

  const markSessionResuming = () => {
    if (!sessionId) return
    const chatStore = useChatStore.getState()
    if (chatStore.sessions[sessionId]) {
      chatStore.updateSession(sessionId, {
        isStreaming: true,
        lastRunFailed: false,
        lastRunError: undefined,
        userStoppedRun: false,
      })
    }
  }

  // ── Approve (DECISION) ──────────────────────────────────────────────
  const handleApprove = async () => {
    if (!sessionId) {
      updateInterrupt(interrupt.id, 'resolved')
      return
    }
    setIsSubmitting(true)
    setError(null)
    try {
      await sendInterruptResponse({
        kind: 'DECISION',
        approved: true,
      })
      updateInterrupt(interrupt.id, 'resolved')
      markSessionResuming()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit')
    } finally {
      setIsSubmitting(false)
    }
  }

  // ── Decline (DECISION) ──────────────────────────────────────────────
  const handleDecline = async () => {
    if (!sessionId) {
      updateInterrupt(interrupt.id, 'rejected')
      return
    }
    setIsSubmitting(true)
    setError(null)
    try {
      await sendInterruptResponse({
        kind: 'DECISION',
        approved: false,
      })
      updateInterrupt(interrupt.id, 'rejected')
      markSessionResuming()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit')
    } finally {
      setIsSubmitting(false)
    }
  }

  // ── Edit (DECISION) ─────────────────────────────────────────────────
  const handleSendEdit = async () => {
    const trimmed = editNote.trim()
    if (!trimmed) return

    if (!sessionId) {
      updateInterrupt(interrupt.id, 'rejected', trimmed)
      await onEditSubmit?.(interrupt, trimmed)
      setIsEditing(false)
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      await sendInterruptResponse({
        kind: 'DECISION',
        approved: false,
      })
      updateInterrupt(interrupt.id, 'rejected', trimmed)
      await onEditSubmit?.(interrupt, trimmed)
      setIsEditing(false)
      setEditNote('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit your edit')
    } finally {
      setIsSubmitting(false)
    }
  }

  // ── Submit answer (TEXT) ───────────────────────────────────────────────────
  const handleSubmitAnswer = async (answer: string) => {
    if (!sessionId) {
      updateInterrupt(interrupt.id, 'resolved', answer)
      return
    }
    setIsSubmitting(true)
    setError(null)
    try {
      await sendInterruptResponse({
        kind: interrupt.type,
        answer,
      })
      updateInterrupt(interrupt.id, 'resolved', answer)
      markSessionResuming()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <motion.div
      layout
      className={cn(
        'relative rounded-xl overflow-hidden max-w-md mx-auto transition-colors duration-500',
        isPending
          ? 'border border-amber-500/30'
          : 'bg-surface border border-border-subtle',
      )}
      style={isPending ? {
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08), rgba(251, 191, 36, 0.04))',
      } : {}}
      transition={{ duration: 0.5, ease: 'easeOut' }}
    >
      {/* Animated amber border glow — fades out when resolved */}
      <AnimatePresence>
        {isPending && (
          <motion.div
            key="border-glow"
            className="absolute inset-0 pointer-events-none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            style={{
              border: '1.5px solid transparent',
              borderRadius: '0.75rem',
              background: 'linear-gradient(135deg, #F59E0B, #FCD34D) border-box',
              WebkitMask: 'linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude',
            }}
          />
        )}
      </AnimatePresence>

      <div className="relative z-10 p-3">
        {/* Header — amber when pending, subtle when resolved */}
        <AnimatePresence initial={false} mode="wait">
          {isPending ? (
            // Opacity-only: this card renders inside VirtualTimelineList's rows, and a
            // replay burst can mount several pending interrupts at once. Animating height
            // (previously here) fights the virtualizer's measurement of this row's final
            // size — the same bug already fixed in ToolExecutionCard's Result block.
            <motion.div
              key="header-pending"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="mb-2"
            >
              <div className="flex items-center gap-2">
                <motion.div
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="flex-shrink-0"
                >
                  <AlertCircle className="w-4 h-4 text-amber-500" />
                </motion.div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="text-xs font-semibold text-amber-500">Needs your okay</h4>
                    {agentName && (
                      <span className="text-xs text-text-tertiary">from <span className="text-text-secondary font-medium">{agentName}</span></span>
                    )}
                    <span className="text-xs text-text-tertiary">
                      {format(new Date(interrupt.createdAt), 'h:mm a')}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="header-resolved"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="mb-2"
            >
              <div className="flex items-center gap-1.5 flex-wrap pl-4">
                {agentName && (
                  <span className="text-xs text-text-tertiary font-medium">{agentName}</span>
                )}
                <span className="text-xs text-text-tertiary">
                  {format(new Date(interrupt.createdAt), 'h:mm a')}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Linked Tool Call badge */}
        <AnimatePresence initial={false}>
          {linkedToolName && isPending && (
            // Opacity-only — see the header block above for why.
            <motion.div
              key="linked-tool"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="mb-2"
            >
              <LinkedToolCall toolName={linkedToolName} toolColor={linkedToolColor} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Question */}
        <p className="text-sm font-medium text-text-primary mb-2 leading-snug pl-4">
          {friendlyCopy.question}
        </p>

        {friendlyCopy.wasRewritten && friendlyCopy.preview && (
          <div className="pl-4 mb-2">
            <button
              type="button"
              onClick={() => setShowRawDetails(prev => !prev)}
              aria-expanded={showRawDetails}
              className="inline-flex items-center gap-1 text-xs text-text-tertiary hover:text-text-primary transition-colors cursor-pointer"
            >
              <span>{showRawDetails ? 'Hide details' : 'Show details'}</span>
              <ChevronDown
                size={12}
                className={cn('transition-transform duration-150', showRawDetails && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
            {showRawDetails && (
              <p className="mt-1.5 text-xs text-text-secondary bg-surface/80 rounded-lg p-2.5 border border-border-subtle whitespace-pre-wrap break-words">
                {friendlyCopy.preview}
              </p>
            )}
          </div>
        )}

        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mb-3 p-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-500 text-xs"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input area — pending vs resolved */}
        <AnimatePresence mode="wait">
          {isPending ? (
            <motion.div
              key="pending-input"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            >
              {interrupt.type === 'DECISION' && !isEditing && (
                <BinaryDecisionInput
                  onConfirm={handleApprove}
                  onReject={handleDecline}
                  onEdit={() => setIsEditing(true)}
                  disabled={isSubmitting}
                  isAnswered={false}
                />
              )}
              {interrupt.type === 'DECISION' && isEditing && (
                <div className="space-y-2 pt-1">
                  <textarea
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="Tell your assistant what to change..."
                    aria-label="Edit request details"
                    rows={2}
                    disabled={isSubmitting}
                    className="w-full rounded-lg border border-border-medium bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary resize-none"
                  />
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditing(false)
                        setEditNote('')
                      }}
                      disabled={isSubmitting}
                      className="min-h-11 px-4 rounded-lg text-xs font-medium text-text-secondary hover:bg-surface-hover transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSendEdit}
                      disabled={isSubmitting || !editNote.trim()}
                      className="min-h-11 px-4 rounded-lg text-xs font-semibold bg-primary text-text-inverse hover:bg-primary-hover transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      Send edit
                    </button>
                  </div>
                </div>
              )}
              {interrupt.type === 'TEXT' && (interrupt.options && interrupt.options.length > 0) && (
                <MultipleChoiceInput
                  options={interrupt.options}
                  allowCustomAnswer={interrupt.allowCustomAnswer}
                  onSubmit={handleSubmitAnswer}
                  disabled={isSubmitting}
                  isAnswered={false}
                />
              )}
              {interrupt.type === 'TEXT' && (!interrupt.options || interrupt.options.length === 0) && (
                <TextInterruptInput
                  onSubmit={handleSubmitAnswer}
                  disabled={isSubmitting}
                  isAnswered={false}
                />
              )}
            </motion.div>
          ) : (
            <motion.div
              key="resolved-input"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            >
              {interrupt.type === 'DECISION' && (
                <BinaryDecisionInput
                  onConfirm={() => {}}
                  onReject={() => {}}
                  disabled={true}
                  isAnswered={true}
                  wasConfirmed={isResolved}
                />
              )}
              {interrupt.type === 'TEXT' && (interrupt.options && interrupt.options.length > 0) && (
                <MultipleChoiceInput
                  options={interrupt.options}
                  allowCustomAnswer={interrupt.allowCustomAnswer}
                  onSubmit={() => {}}
                  disabled={true}
                  isAnswered={true}
                  selectedAnswer={interrupt.answer}
                />
              )}
              {interrupt.type === 'TEXT' && (!interrupt.options || interrupt.options.length === 0) && (
                <TextInterruptInput
                  onSubmit={() => {}}
                  disabled={true}
                  isAnswered={true}
                  submittedAnswer={interrupt.answer}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

export const InterruptRequestCard = memo(
  InterruptRequestCardComponent,
  (prev, next) =>
    prev.interrupt.id === next.interrupt.id &&
    prev.interrupt.status === next.interrupt.status &&
    prev.interrupt.answer === next.interrupt.answer &&
    // prompt/options/createdAt can't actually change today (addInterrupt is a one-shot
    // idempotent add and updateInterrupt only ever touches status/answer), but comparing
    // them defensively means this doesn't silently start showing stale content the moment
    // either of those gains the ability to correct an already-created interrupt.
    prev.interrupt.question === next.interrupt.question &&
    prev.interrupt.createdAt === next.interrupt.createdAt &&
    (prev.interrupt.options ?? []).map((o) => o.value).join(',') ===
      (next.interrupt.options ?? []).map((o) => o.value).join(',') &&
    prev.linkedToolName === next.linkedToolName &&
    prev.linkedToolColor === next.linkedToolColor &&
    prev.sessionId === next.sessionId &&
    prev.agentName === next.agentName,
)

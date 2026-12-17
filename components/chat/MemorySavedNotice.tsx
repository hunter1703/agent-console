'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Sparkles, X } from 'lucide-react'
import { ENABLE_MEMORY_PANEL, forgetMemory } from '@/lib/api/memory'
import { useMemoryNoticeStore } from '@/lib/stores/memoryNoticeStore'

const EMPTY_NOTICES: never[] = []

export interface MemorySavedNoticeProps {
  sessionId?: string
}

/**
 * Small, gentle inline notice shown in chat when the assistant saves a memory,
 * giving the user a one-tap Undo action.
 */
export function MemorySavedNotice({ sessionId }: MemorySavedNoticeProps) {
  const queryClient = useQueryClient()
  const notices = useMemoryNoticeStore((state) =>
    sessionId ? state.noticesBySession[sessionId] ?? EMPTY_NOTICES : EMPTY_NOTICES
  )
  const markUndone = useMemoryNoticeStore((state) => state.markUndone)
  const dismissNotice = useMemoryNoticeStore((state) => state.dismissNotice)
  const [undoingId, setUndoingId] = useState<string | null>(null)

  if (!ENABLE_MEMORY_PANEL || !sessionId || notices.length === 0) {
    return null
  }

  const latest = notices[notices.length - 1]

  const handleUndo = async () => {
    setUndoingId(latest.memoryId)
    try {
      await forgetMemory(latest.memoryId)
      markUndone(sessionId, latest.memoryId)
      queryClient.invalidateQueries({ queryKey: ['memories', 'list'] })
    } finally {
      setUndoingId(null)
    }
  }

  return (
    <div
      role="status"
      data-testid="memory-saved-notice"
      className="mx-auto max-w-3xl px-4 py-1.5"
    >
      <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-border-subtle bg-surface px-3.5 py-1.5 text-xs text-text-secondary shadow-xs">
        <Sparkles size={13} className="text-primary flex-shrink-0" aria-hidden="true" />
        {latest.undone ? (
          <span>Removed from memory</span>
        ) : (
          <>
            <span className="font-medium text-text-primary">I&apos;ll remember that</span>
            {latest.fact && (
              <span className="text-text-tertiary truncate max-w-56">
                &ldquo;{latest.fact}&rdquo;
              </span>
            )}
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoingId === latest.memoryId}
              className="min-h-8 px-2 rounded-md font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              {undoingId === latest.memoryId ? 'Undoing…' : 'Undo'}
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => dismissNotice(sessionId, latest.memoryId)}
          aria-label="Dismiss memory notice"
          className="min-w-8 min-h-8 inline-flex items-center justify-center rounded-full text-text-tertiary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
        >
          <X size={12} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

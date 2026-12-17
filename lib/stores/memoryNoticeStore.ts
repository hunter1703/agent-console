import { create } from 'zustand'

export interface MemorySavedNoticeItem {
  id: string
  memoryId: string
  fact: string
  subject?: string
  sessionId: string
  undone?: boolean
}

interface MemoryNoticeState {
  noticesBySession: Record<string, MemorySavedNoticeItem[]>
  addNotice: (sessionId: string, notice: Omit<MemorySavedNoticeItem, 'id' | 'sessionId'>) => void
  markUndone: (sessionId: string, memoryId: string) => void
  dismissNotice: (sessionId: string, memoryId: string) => void
  clearForSession: (sessionId: string) => void
}

export const useMemoryNoticeStore = create<MemoryNoticeState>((set) => ({
  noticesBySession: {},

  addNotice: (sessionId, notice) =>
    set((state) => {
      const existing = state.noticesBySession[sessionId] || []
      if (existing.some(item => item.memoryId === notice.memoryId)) {
        return state
      }
      return {
        noticesBySession: {
          ...state.noticesBySession,
          [sessionId]: [
            ...existing,
            {
              ...notice,
              id: notice.memoryId,
              sessionId,
            },
          ],
        },
      }
    }),

  markUndone: (sessionId, memoryId) =>
    set((state) => ({
      noticesBySession: {
        ...state.noticesBySession,
        [sessionId]: (state.noticesBySession[sessionId] || []).map(item =>
          item.memoryId === memoryId ? { ...item, undone: true } : item
        ),
      },
    })),

  dismissNotice: (sessionId, memoryId) =>
    set((state) => ({
      noticesBySession: {
        ...state.noticesBySession,
        [sessionId]: (state.noticesBySession[sessionId] || []).filter(
          item => item.memoryId !== memoryId
        ),
      },
    })),

  clearForSession: (sessionId) =>
    set((state) => {
      const next = { ...state.noticesBySession }
      delete next[sessionId]
      return { noticesBySession: next }
    }),
}))

export interface SessionCountLabelParams {
  isLoading: boolean
  hasError: boolean
  sessionsCount: number
  filteredCount: number
  totalElements?: number
  searchQuery: string
}

/**
 * Computes the summary text above the sessions list.
 * Never reports "No sessions" when sessions are loaded or while loading/errored.
 */
export function getSessionCountLabel({
  isLoading,
  hasError,
  sessionsCount,
  filteredCount,
  totalElements,
  searchQuery,
}: SessionCountLabelParams): string {
  if (isLoading && sessionsCount === 0) {
    return 'Loading chats...'
  }
  if (hasError && sessionsCount === 0) {
    return ''
  }

  const effectiveTotal = Math.max(sessionsCount, totalElements ?? 0)
  if (effectiveTotal === 0) {
    return 'No chats yet'
  }

  if (searchQuery.trim()) {
    return `${filteredCount} of ${effectiveTotal} ${effectiveTotal === 1 ? 'chat' : 'chats'} matching "${searchQuery}"`
  }

  return `${effectiveTotal} ${effectiveTotal === 1 ? 'chat' : 'chats'}`
}

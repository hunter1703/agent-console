/**
 * Turns placeholder/empty backend conversation names into friendly copy ("New chat").
 */
export function displayConversationName(
  name?: string | null,
  fallback = 'New chat'
): string {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (!trimmed) return fallback

  const lower = trimmed.toLowerCase()
  if (lower === 'untitled conversation' || lower === 'untitled session') {
    return fallback
  }

  return trimmed
}

/**
 * True when a conversation name is empty or still uses the backend's untitled placeholder.
 */
export function isUntitledConversationName(name?: string | null): boolean {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (!trimmed) return true
  const lower = trimmed.toLowerCase()
  return lower === 'untitled conversation' || lower === 'untitled session'
}

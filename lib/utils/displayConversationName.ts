const TITLE_MAX_WORDS = 7
const TITLE_MAX_CHARS = 56

function stripMarkdownAndLineBreaks(input: string): string {
  return input
    // Keep code content without backtick fences
    .replace(/```[^\n]*\n?([\s\S]*?)```/g, ' $1 ')
    // Images ![alt](url) and links [label](url) -> alt / label
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Inline code
    .replace(/`([^`]*)`/g, '$1')
    // Headings, blockquotes, list bullets, numbered lists, horizontal rules at line starts
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*([-*_]){3,}\s*$/gm, ' ')
    // Bold, italic, strikethrough markers
    .replace(/(\*\*\*|___|\*\*|__|~~|\*)/g, '')
    .replace(/(^|\s)_+|_+(\s|$)/g, '$1$2')
    // Collapse line breaks and extra whitespace
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function summarizeFirstUserMessage(firstUserMessage?: string | null): string | null {
  if (typeof firstUserMessage !== 'string') return null
  const cleaned = stripMarkdownAndLineBreaks(firstUserMessage)
  if (!cleaned) return null

  const words = cleaned.split(' ').filter(Boolean)
  if (words.length === 0) return null

  if (words.length > TITLE_MAX_WORDS) {
    return `${words.slice(0, TITLE_MAX_WORDS).join(' ')}…`
  }

  if (cleaned.length <= TITLE_MAX_CHARS) {
    return words.join(' ')
  }

  // Cut at word boundary within max character length when individual words are extra long
  let acc = ''
  for (const word of words) {
    const candidate = acc ? `${acc} ${word}` : word
    if (candidate.length > TITLE_MAX_CHARS) {
      return acc ? `${acc}…` : `${word.slice(0, TITLE_MAX_CHARS)}…`
    }
    acc = candidate
  }
  return acc
}

/**
 * Extracts the first non-empty visible user message content from a conversation's messages.
 */
export function getFirstUserMessageContent(
  messages?: ReadonlyArray<{ role?: string; content?: string; internal?: boolean }> | null
): string | undefined {
  if (!messages || messages.length === 0) return undefined
  for (const msg of messages) {
    if (msg.role === 'user' && !msg.internal && typeof msg.content === 'string' && msg.content.trim()) {
      return msg.content
    }
  }
  return undefined
}

/**
 * Turns placeholder/empty backend conversation names into either a short summary of the
 * first user message or friendly fallback ("New chat"). Real backend titles always win.
 */
export function displayConversationName(
  name?: string | null,
  firstUserMessage?: string | null,
  fallback = 'New chat'
): string {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (trimmed && !isUntitledConversationName(trimmed)) {
    return trimmed
  }

  const fromMessage = summarizeFirstUserMessage(firstUserMessage)
  if (fromMessage) {
    return fromMessage
  }

  return fallback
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

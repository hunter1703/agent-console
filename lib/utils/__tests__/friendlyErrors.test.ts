import { describe, it, expect } from 'vitest'
import { formatFriendlyError } from '../friendlyErrors'

describe('formatFriendlyError', () => {
  it('turns Gmail / connector errors into plain-English reconnect prompts', () => {
    const result = formatFriendlyError(new Error('gmail OAuth token expired'))
    expect(result.message).toBe("I couldn't reach Gmail. Reconnect?")
    expect(result.actionLabel).toBe('Reconnect Gmail')
    expect(result.actionHref).toBe('/connections')
  })

  it('handles session expiry, network, and generic errors cleanly', () => {
    expect(formatFriendlyError({ status: 401, message: 'Unauthorized' }).actionHref).toBe('/login')
    expect(formatFriendlyError(new Error('Failed to fetch'), 'your chats').actionLabel).toBe(
      'Try again'
    )
    expect(formatFriendlyError(new Error('ECONNREFUSED'), 'your chats').title).toContain(
      "couldn't connect"
    )
  })
})

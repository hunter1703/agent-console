import { describe, it, expect } from 'vitest'
import { displayConversationName } from '../displayConversationName'

describe('displayConversationName (S2)', () => {
  it('shows Untitled Conversation and empty names as "New chat"', () => {
    expect(displayConversationName('Untitled Conversation')).toBe('New chat')
    expect(displayConversationName('untitled conversation')).toBe('New chat')
    expect(displayConversationName('Untitled Session')).toBe('New chat')
    expect(displayConversationName('')).toBe('New chat')
    expect(displayConversationName('   ')).toBe('New chat')
    expect(displayConversationName(null)).toBe('New chat')
    expect(displayConversationName(undefined)).toBe('New chat')
  })

  it('preserves real conversation titles cleanly trimmed', () => {
    expect(displayConversationName('  Diwali launch plan  ')).toBe('Diwali launch plan')
  })
})

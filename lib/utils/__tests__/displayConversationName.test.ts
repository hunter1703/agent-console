import { describe, it, expect } from 'vitest'
import {
  displayConversationName,
  getFirstUserMessageContent,
} from '../displayConversationName'

describe('displayConversationName (S2 + T4)', () => {
  it('shows Untitled Conversation and empty names as "New chat" when there is no user message', () => {
    expect(displayConversationName('Untitled Conversation')).toBe('New chat')
    expect(displayConversationName('untitled conversation')).toBe('New chat')
    expect(displayConversationName('Untitled Session')).toBe('New chat')
    expect(displayConversationName('')).toBe('New chat')
    expect(displayConversationName('   ')).toBe('New chat')
    expect(displayConversationName(null)).toBe('New chat')
    expect(displayConversationName(undefined)).toBe('New chat')
    expect(displayConversationName('Untitled Conversation', '   \n  ')).toBe('New chat')
  })

  it('always prefers a real backend title over the first user message', () => {
    expect(
      displayConversationName('  Diwali launch plan  ', 'Write an Instagram caption for Diwali sweets tomorrow')
    ).toBe('Diwali launch plan')
  })

  it('summarizes a long first user message at a word boundary ending with ellipsis', () => {
    const longPrompt =
      'Write a Diwali caption for my bakery shop tomorrow morning with three hashtags'
    const result = displayConversationName('Untitled Conversation', longPrompt)

    expect(result).toBe('Write a Diwali caption for my bakery…')
    expect(result.endsWith('…')).toBe(true)
  })

  it('keeps short first user messages intact without ellipsis', () => {
    expect(
      displayConversationName('Untitled Conversation', 'Check today inventory levels')
    ).toBe('Check today inventory levels')
  })

  it('strips markdown formatting and line breaks from first user messages', () => {
    const markdownPrompt = [
      '# Weekly Report',
      '> Please check **November sales** and [our store sheet](https://example.com/sheet)',
      '- Highlight *top 5 items* from `orders.csv`',
    ].join('\n')

    expect(displayConversationName('', markdownPrompt)).toBe(
      'Weekly Report Please check November sales and…'
    )
  })

  it('extracts the first non-internal user message safely', () => {
    expect(
      getFirstUserMessageContent([
        { role: 'system', content: 'System instruction', internal: true },
        { role: 'assistant', content: 'Hello!' },
        { role: 'user', content: 'Help me draft an email' },
        { role: 'user', content: 'Second message' },
      ])
    ).toBe('Help me draft an email')

    expect(getFirstUserMessageContent([])).toBeUndefined()
  })
})

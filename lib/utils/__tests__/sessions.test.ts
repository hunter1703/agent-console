import { describe, it, expect } from 'vitest'
import { getSessionCountLabel } from '../sessions'

describe('getSessionCountLabel', () => {
  it('never returns "No sessions" when sessions are listed even if totalElements is 0 or undefined', () => {
    expect(
      getSessionCountLabel({
        isLoading: false,
        hasError: false,
        sessionsCount: 5,
        filteredCount: 5,
        totalElements: 0,
        searchQuery: '',
      })
    ).toBe('5 chats')

    expect(
      getSessionCountLabel({
        isLoading: false,
        hasError: false,
        sessionsCount: 1,
        filteredCount: 1,
        totalElements: undefined,
        searchQuery: '',
      })
    ).toBe('1 chat')
  })

  it('shows loading label while loading with no cached sessions', () => {
    expect(
      getSessionCountLabel({
        isLoading: true,
        hasError: false,
        sessionsCount: 0,
        filteredCount: 0,
        totalElements: 0,
        searchQuery: '',
      })
    ).toBe('Loading chats...')
  })

  it('shows empty and search counts accurately', () => {
    expect(
      getSessionCountLabel({
        isLoading: false,
        hasError: false,
        sessionsCount: 0,
        filteredCount: 0,
        totalElements: 0,
        searchQuery: '',
      })
    ).toBe('No chats yet')

    expect(
      getSessionCountLabel({
        isLoading: false,
        hasError: false,
        sessionsCount: 3,
        filteredCount: 1,
        totalElements: 10,
        searchQuery: 'invoice',
      })
    ).toBe('1 of 10 chats matching "invoice"')
  })
})

import '@testing-library/jest-dom/vitest'
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemorySavedNotice } from '../MemorySavedNotice'
import { useMemoryNoticeStore } from '@/lib/stores/memoryNoticeStore'
import { listMemories, resetPreviewMemoriesForTest, saveMemory } from '@/lib/api/memory'

describe('MemorySavedNotice', () => {
  beforeEach(() => {
    resetPreviewMemoriesForTest()
    useMemoryNoticeStore.setState({ noticesBySession: {} })
  })

  it('shows "I\'ll remember that · Undo" and removes the memory when Undo is clicked', async () => {
    const user = userEvent.setup()
    await saveMemory({
      id: 'mem-undo-1',
      subject: 'Your Business',
      fact: 'We ship orders every Friday.',
      source: 'Chat with Helper',
      sessionId: 'sess-1',
    })

    useMemoryNoticeStore.getState().addNotice('sess-1', {
      memoryId: 'mem-undo-1',
      fact: 'We ship orders every Friday.',
      subject: 'Your Business',
    })

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemorySavedNotice sessionId="sess-1" />
      </QueryClientProvider>
    )

    const notice = screen.getByTestId('memory-saved-notice')
    expect(notice).toHaveTextContent("I'll remember that")
    expect(notice).toHaveTextContent('We ship orders every Friday.')

    await user.click(screen.getByRole('button', { name: 'Undo' }))

    expect(await screen.findByText('Removed from memory')).toBeInTheDocument()
    const remaining = await listMemories()
    expect(remaining.some(m => m.id === 'mem-undo-1')).toBe(false)
  })
})

import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import SessionsPage from '../page'
import { apiClient } from '@/lib/api/client'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('@/lib/api/services', () => ({
  listSessions: vi.fn().mockResolvedValue({
    items: [
      {
        id: 'conv-1',
        name: 'Untitled Conversation',
        agentId: 'agent-1',
        createdTime: Date.now() - 60000,
        updatedTime: Date.now() - 10000,
      },
      {
        id: 'conv-2',
        name: 'Diwali Instagram plan',
        agentId: 'agent-1',
        createdTime: Date.now() - 120000,
        updatedTime: Date.now() - 5000,
      },
    ],
    totalElements: 2,
  }),
  deleteSession: vi.fn(),
}))

describe('SessionsPage Conversation support (S2)', () => {
  beforeEach(() => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({
      items: [{ id: 'agent-1', name: 'Social Media Manager Agent' }],
    })
  })

  it('renders Conversation records without status or parentSessionId and maps Untitled Conversation to "New chat"', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <SessionsPage />
      </QueryClientProvider>
    )

    expect(await screen.findByText('New chat')).toBeInTheDocument()
    expect(screen.getByText('Diwali Instagram plan')).toBeInTheDocument()
    expect(screen.queryByText('Untitled Conversation')).not.toBeInTheDocument()

    // Search matches both friendly "New chat" and real conversation titles
    const user = userEvent.setup()
    const search = screen.getByPlaceholderText('Search sessions...')
    await user.type(search, 'New chat')

    expect(screen.getByText('New chat')).toBeInTheDocument()
    expect(screen.queryByText('Diwali Instagram plan')).not.toBeInTheDocument()
  })
})

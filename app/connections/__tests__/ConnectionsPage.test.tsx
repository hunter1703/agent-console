import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import ConnectionsPage from '../page'
import NewConnectionPage from '../new/page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('@/lib/api/connections', () => ({
  listConnections: vi.fn().mockResolvedValue({
    items: [
      { id: 'c1', name: 'Work Gmail', appName: 'gmail' },
      { id: 'c2', name: 'Instagram Shop' },
      { id: 'c3', name: 'Custom Webhook' },
    ],
  }),
  deleteConnection: vi.fn(),
  saveConnection: vi.fn(),
}))

vi.mock('@/components/forms/DynamicForm', () => ({
  DynamicForm: () => <div data-testid="dynamic-form-mock" />,
}))

describe('Connections & NewConnection plain wording (C4)', () => {
  it('shows plain subtitle without MCP server and shows app badges when known', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <ConnectionsPage />
      </QueryClientProvider>
    )

    expect(
      screen.getByText('Connect the apps your assistants can use, like Gmail, Google Calendar or Instagram.')
    ).toBeInTheDocument()
    expect(screen.queryByText(/MCP server/i)).not.toBeInTheDocument()

    expect(await screen.findByText('Work Gmail')).toBeInTheDocument()
    expect(screen.getByText('Gmail')).toBeInTheDocument()
    expect(screen.getByText('Instagram Shop')).toBeInTheDocument()
    expect(screen.getByText('Instagram')).toBeInTheDocument()
    expect(screen.getByText('Custom Webhook')).toBeInTheDocument()
  })

  it('uses plain subtitle without MCP server on /connections/new', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <NewConnectionPage />
      </QueryClientProvider>
    )

    expect(
      screen.getByText('Connect the apps your assistants can use, like Gmail, Google Calendar or Instagram.')
    ).toBeInTheDocument()
    expect(screen.queryByText(/MCP server/i)).not.toBeInTheDocument()
  })
})

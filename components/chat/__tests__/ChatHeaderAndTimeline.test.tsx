import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChatHeader } from '../ChatHeader'
import { getTimelineItemEstimatedSize } from '../ChatTimeline'
import { useAuthStore } from '@/lib/store/auth'

const mockPush = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

describe('ChatHeader and ChatTimeline helpers', () => {
  beforeEach(() => {
    mockPush.mockReset()
    useAuthStore.setState({
      isAuthenticated: true,
      isChecking: false,
      user: { id: 'u1', displayName: 'Megh' },
      roleIds: ['user'],
    })
  })

  it('renders agent display name, description, and Dashboard button', async () => {
    const user = userEvent.setup()
    render(
      <ChatHeader
        displayAgent={{ id: 'agent-1', name: 'Marketing Helper', description: 'Plans posts' }}
      />
    )

    expect(screen.getByRole('heading', { name: 'Chat with Marketing Helper' })).toBeInTheDocument()
    expect(screen.getByText('Plans posts')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Dashboard/i }))
    expect(mockPush).toHaveBeenCalledWith('/dashboard')
  })

  it('estimates stable virtualized sizes by timeline item type', () => {
    expect(getTimelineItemEstimatedSize('message')).toBe(110)
    expect(getTimelineItemEstimatedSize('tool_call')).toBe(260)
    expect(getTimelineItemEstimatedSize('plan')).toBe(220)
    expect(getTimelineItemEstimatedSize('interrupt')).toBe(260)
    expect(getTimelineItemEstimatedSize('correction')).toBe(150)
    expect(getTimelineItemEstimatedSize('reasoning')).toBe(150)
    expect(getTimelineItemEstimatedSize(undefined)).toBe(150)
  })
})

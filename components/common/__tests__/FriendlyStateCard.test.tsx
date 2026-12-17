import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FriendlyStateCard } from '../FriendlyStateCard'

describe('FriendlyStateCard', () => {
  it('renders plain-English error copy and triggers the single next step action', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()

    render(
      <FriendlyStateCard
        variant="error"
        title="I couldn't reach Gmail"
        description="I couldn't reach Gmail. Reconnect?"
        actionLabel="Reconnect Gmail"
        onAction={onAction}
      />
    )

    expect(screen.getByRole('heading', { name: "I couldn't reach Gmail" })).toBeInTheDocument()
    expect(screen.getByText("I couldn't reach Gmail. Reconnect?")).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reconnect Gmail' }))
    expect(onAction).toHaveBeenCalledTimes(1)
  })
})

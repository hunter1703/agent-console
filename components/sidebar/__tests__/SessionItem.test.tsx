import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SessionItem } from '../SessionItem'

describe('SessionItem (C2)', () => {
  it('hides lastMessage when it matches the session title or is empty', () => {
    const { rerender } = render(
      <SessionItem
        id="s1"
        sessionTitle="Instagram campaign plan"
        agentName="Social Media Manager"
        lastMessage="Instagram campaign plan"
        lastActivity={new Date()}
      />
    )

    expect(screen.getAllByText('Instagram campaign plan')).toHaveLength(1)

    rerender(
      <SessionItem
        id="s1"
        sessionTitle="Instagram campaign plan"
        agentName="Social Media Manager"
        lastMessage="   "
        lastActivity={new Date()}
      />
    )

    expect(screen.getAllByText('Instagram campaign plan')).toHaveLength(1)
  })

  it('renders lastMessage when it differs from the session title', () => {
    render(
      <SessionItem
        id="s2"
        sessionTitle="Instagram campaign plan"
        agentName="Social Media Manager"
        lastMessage="Drafted 3 reel captions for Friday."
        lastActivity={new Date()}
      />
    )

    expect(screen.getByText('Instagram campaign plan')).toBeInTheDocument()
    expect(screen.getByText('Drafted 3 reel captions for Friday.')).toBeInTheDocument()
  })
})

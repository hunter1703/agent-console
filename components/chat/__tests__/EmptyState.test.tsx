import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { EmptyState } from '../EmptyState'
import { useAuthStore } from '@/lib/store/auth'
import type { Agent } from '@/lib/api/types'

vi.mock('framer-motion', () => {
  const MOTION_PROPS = new Set([
    'whileHover',
    'whileTap',
    'initial',
    'animate',
    'exit',
    'transition',
  ])

  const createMotionComponent = (tag: string) => {
    const MotionComponent = React.forwardRef<HTMLElement, Record<string, unknown>>(
      ({ children, ...rest }, ref) => {
        const domProps = Object.fromEntries(
          Object.entries(rest).filter(([key]) => !MOTION_PROPS.has(key))
        )
        return React.createElement(tag, { ...domProps, ref }, children as React.ReactNode)
      }
    )
    MotionComponent.displayName = `motion.${tag}`
    return MotionComponent
  }

  return {
    motion: new Proxy(
      {},
      {
        get: (_target, prop: string) => createMotionComponent(prop),
      }
    ),
  }
})

describe('EmptyState', () => {
  beforeEach(() => {
    useAuthStore.setState({
      isAuthenticated: true,
      isChecking: false,
      user: { id: 'u1', displayName: 'Megh Thakkar' },
      roleIds: ['user'],
    })
  })

  it('greets user by first name, displays agent identity, and triggers prompt click', async () => {
    const user = userEvent.setup()
    const onPromptClick = vi.fn()
    const agent: Agent = {
      id: 'inbox-helper',
      agentId: 'inbox-helper',
      name: 'Inbox Helper',
      description: 'Keeps track of Gmail threads and calendar reminders.',
      createdTime: '2026-01-01T00:00:00Z',
      updatedTime: '2026-01-01T00:00:00Z',
    }

    render(<EmptyState agent={agent} onPromptClick={onPromptClick} />)

    expect(screen.getByText(/Good (morning|afternoon|evening), Megh/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Inbox Helper' })).toBeInTheDocument()
    expect(
      screen.getByText('Keeps track of Gmail threads and calendar reminders.')
    ).toBeInTheDocument()

    const promptButtons = screen.getAllByTestId('suggested-prompt')
    expect(promptButtons).toHaveLength(3)
    expect(screen.queryByText(/Write some code/i)).not.toBeInTheDocument()

    await user.click(promptButtons[0])
    expect(onPromptClick).toHaveBeenCalledTimes(1)
  })
})

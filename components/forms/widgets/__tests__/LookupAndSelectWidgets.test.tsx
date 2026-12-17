import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { LookupWidget } from '../LookupWidget'
import { SelectWidget } from '../SelectWidget'
import type { LayoutField } from '@/lib/types/schema'

const mockApiPost = vi.fn()
const mockApiGet = vi.fn()

vi.mock('@/lib/api/client', () => ({
  apiClient: {
    post: (...args: unknown[]) => mockApiPost(...args),
    get: (...args: unknown[]) => mockApiGet(...args),
  },
}))

vi.mock('framer-motion', () => {
  const MOTION_PROPS = new Set([
    'whileHover',
    'whileTap',
    'initial',
    'animate',
    'exit',
    'transition',
    'variants',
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
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  }
})

describe('LookupWidget and SelectWidget friendly copy and app logos', () => {
  beforeEach(() => {
    mockApiPost.mockReset()
    mockApiGet.mockReset()
  })

  it('shows "Choose an app..." and renders friendly app names for ConnectorApp lookup', async () => {
    const user = userEvent.setup()
    mockApiPost.mockResolvedValue({
      items: [
        { id: 'gcalendar', name: 'gcalendar' },
        { id: 'gmail', name: 'gmail' },
        { id: 'brave', name: 'brave' },
      ],
    })

    const field: LayoutField = {
      pointer: '#/properties/appName',
      label: 'App',
      widget: 'LOOKUP',
      lookup: { assetType: 'ConnectorApp' },
    }

    render(<LookupWidget field={field} value={null} onChange={vi.fn()} />)

    const trigger = screen.getByText('Choose an app...')
    expect(trigger).toBeInTheDocument()

    await user.click(trigger)

    expect(await screen.findByText('Google Calendar')).toBeInTheDocument()
    expect(screen.getByText('Gmail')).toBeInTheDocument()
    expect(screen.getByText('Brave Search')).toBeInTheDocument()
  })

  it('shows "Choose how to sign in..." for ConnectorAuthType lookup', () => {
    const field: LayoutField = {
      pointer: '#/properties/authType',
      label: 'Sign in',
      widget: 'LOOKUP',
      lookup: { assetType: 'ConnectorAuthType' },
    }

    render(<LookupWidget field={field} value={null} onChange={vi.fn()} />)
    expect(screen.getByText('Choose how to sign in...')).toBeInTheDocument()
  })

  it('uses friendly placeholders in SelectWidget for connectorapp and connectorauthtype labels', () => {
    const appField: LayoutField = {
      pointer: '#/properties/appName',
      label: 'connectorapp',
      widget: 'SELECT',
      options: ['gcalendar'],
    }
    const authField: LayoutField = {
      pointer: '#/properties/authType',
      label: 'connectorauthtype',
      widget: 'SELECT',
      options: ['oauth2'],
    }

    render(
      <>
        <SelectWidget field={appField} value="" onChange={vi.fn()} />
        <SelectWidget field={authField} value="" onChange={vi.fn()} />
      </>
    )

    expect(screen.getByText('Choose an app...')).toBeInTheDocument()
    expect(screen.getByText('Choose how to sign in...')).toBeInTheDocument()
  })
})

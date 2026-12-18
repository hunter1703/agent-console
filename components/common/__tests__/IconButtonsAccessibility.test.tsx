import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { Toggle } from '../Toggle'
import { FormSection } from '@/components/forms/FormSection'
import { MapWidget } from '@/components/forms/widgets/MapWidget'
import { ToolExecutionCard } from '@/components/chat/ToolExecutionCard'
import { KnowledgeToolCard } from '@/components/chat/KnowledgeToolCard'
import type { LayoutField } from '@/lib/types/schema'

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

  const cache = new Map<string, React.ComponentType<Record<string, unknown>>>()
  const getMotionComponent = (tag: string) => {
    if (!cache.has(tag)) {
      const MotionComponent = React.forwardRef<HTMLElement, Record<string, unknown>>(
        ({ children, ...rest }, ref) => {
          const domProps = Object.fromEntries(
            Object.entries(rest).filter(([key]) => !MOTION_PROPS.has(key))
          )
          return React.createElement(tag, { ...domProps, ref }, children as React.ReactNode)
        }
      )
      MotionComponent.displayName = `motion.${tag}`
      cache.set(tag, MotionComponent)
    }
    return cache.get(tag)!
  }

  return {
    motion: new Proxy(
      {},
      {
        get: (_target, prop: string) => getMotionComponent(prop),
      }
    ),
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  }
})

describe('Icon-only button accessible labels', () => {
  it('gives Toggle switch an accessible label with and without a visible label prop', () => {
    const { rerender } = render(<Toggle checked={false} onChange={vi.fn()} />)
    expect(screen.getByRole('switch', { name: 'Toggle setting' })).toBeInTheDocument()

    rerender(<Toggle checked={true} onChange={vi.fn()} label="Notifications" />)
    expect(screen.getByRole('switch', { name: 'Notifications' })).toBeInTheDocument()
  })

  it('gives FormSection collapsible toggle button an accessible label and expanded state', async () => {
    const user = userEvent.setup()
    const field: LayoutField = {
      pointer: '/name',
      label: 'Name',
      type: 'STRING',
      dataType: 'STRING',
      widget: 'TEXT',
    } as unknown as LayoutField

    render(
      <FormSection
        name="Advanced settings"
        collapsible
        fields={[{ pointer: '/name', field, value: 'Demo', onChange: vi.fn() }]}
      />
    )

    const collapseBtn = screen.getByRole('button', { name: 'Collapse Advanced settings' })
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true')

    await user.click(collapseBtn)
    expect(screen.getByRole('button', { name: 'Expand Advanced settings' })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
  })

  it('gives MapWidget remove icon button an aria-label', () => {
    const field = {
      pointer: '/headers',
      label: 'Headers',
      type: 'MAP',
      dataType: 'MAP',
      entryKey: { pointer: '/headers/key', label: 'Key', type: 'STRING', dataType: 'STRING', widget: 'TEXT' },
      entryValue: { pointer: '/headers/val', label: 'Value', type: 'STRING', dataType: 'STRING', widget: 'TEXT' },
    } as unknown as LayoutField

    render(<MapWidget field={field} value={{ Accept: 'application/json' }} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Remove entry' })).toBeInTheDocument()
  })

  it('gives ToolExecutionCard and KnowledgeToolCard view-mode icon buttons explicit aria-labels', () => {
    const { rerender } = render(
      <ToolExecutionCard
        toolName="custom_tool"
        status="completed"
        defaultExpanded={true}
      />
    )
    expect(screen.getByRole('button', { name: 'Visual formatted presentation' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Raw JSON payload' })).toBeInTheDocument()

    rerender(
      <KnowledgeToolCard
        toolName="read_knowledge_source"
        status="completed"
        defaultExpanded={true}
      />
    )
    expect(screen.getByRole('button', { name: 'Visual document reader' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Raw JSON payload' })).toBeInTheDocument()
  })
})

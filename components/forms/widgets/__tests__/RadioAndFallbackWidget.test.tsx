import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React, { useState } from 'react'
import { WidgetFactory } from '../WidgetFactory'
import { CollectionWidget } from '../CollectionWidget'
import { DynamicForm } from '../../DynamicForm'
import { useAuthStore } from '@/lib/store/auth'
import type { BuilderDefinition, LayoutField } from '@/lib/types/schema'

const mockUseSchema = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
}))

vi.mock('@/lib/api/schemas', () => ({
  useSchema: (...args: unknown[]) => mockUseSchema(...args),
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
    'layout',
  ])

  const cache = new Map<string, React.ComponentType<Record<string, unknown>>>()

  const getMotionComponent = (tag: string) => {
    const existing = cache.get(tag)
    if (existing) return existing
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
    return MotionComponent
  }

  return {
    motion: new Proxy(
      {},
      {
        get: (_target, prop: string) => getMotionComponent(prop),
      }
    ),
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    Reorder: {
      Group: ({ children, ...rest }: { children: React.ReactNode } & Record<string, unknown>) => (
        <div {...rest}>{children}</div>
      ),
      Item: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    },
  }
})

function makeField(overrides: Partial<LayoutField>): LayoutField {
  return {
    label: 'Approval Mode',
    widget: 'RADIO',
    step: 'general',
    section: 'main',
    order: 1,
    access: { create: 'REQUIRED', edit: 'EDITABLE', view: 'READ_ONLY' },
    currentAccess: 'REQUIRED',
    options: ['Ask first', 'Auto-run', 'Off'],
    ...overrides,
  }
}

describe('RadioWidget and unknown widget fallback (T1)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: { id: 'u1', email: 'owner@shop.com' },
      roleIds: [],
      isAuthenticated: true,
    })
    mockUseSchema.mockReset()
  })

  it('renders RADIO as an accessible radiogroup with real radio inputs and supports selection and arrow navigation', async () => {
    const user = userEvent.setup()
    const field = makeField({ label: 'Delivery Mode', options: ['Email', 'WhatsApp', 'SMS'] })

    function ControlledRadio() {
      const [val, setVal] = useState('')
      return <WidgetFactory field={field} value={val} onChange={(v) => setVal(String(v))} />
    }

    render(<ControlledRadio />)

    const group = screen.getByRole('radiogroup', { name: 'Delivery Mode' })
    expect(group).toBeInTheDocument()

    const emailRadio = screen.getByRole('radio', { name: 'Email' }) as HTMLInputElement
    const whatsappRadio = screen.getByRole('radio', { name: 'WhatsApp' }) as HTMLInputElement
    const smsRadio = screen.getByRole('radio', { name: 'SMS' }) as HTMLInputElement

    expect(emailRadio).toHaveAttribute('type', 'radio')
    expect(whatsappRadio).toHaveAttribute('type', 'radio')

    await user.click(emailRadio)
    expect(emailRadio.checked).toBe(true)

    await user.keyboard('{ArrowDown}')
    expect(whatsappRadio.checked).toBe(true)
    expect(document.activeElement).toBe(whatsappRadio)

    await user.keyboard('{ArrowRight}')
    expect(smsRadio.checked).toBe(true)

    await user.keyboard('{ArrowUp}')
    expect(whatsappRadio.checked).toBe(true)
  })

  it('renders RADIO inside CollectionWidget and initializes new items cleanly', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const field = makeField({
      label: 'Channels',
      collection: true,
      options: ['Instagram', 'WhatsApp'],
    })

    render(
      <CollectionWidget
        field={field}
        value={['Instagram']}
        onChange={onChange}
      />
    )

    const radio = screen.getByRole('radio', { name: 'WhatsApp' })
    await user.click(radio)
    expect(onChange).toHaveBeenLastCalledWith(['WhatsApp'])

    await user.click(screen.getByRole('button', { name: /Add Channels/i }))
    expect(onChange).toHaveBeenLastCalledWith(['Instagram', null])
  })

  it('validates required RADIO fields and submits the exact option value just like SELECT', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn().mockResolvedValue(undefined)

    const radioField = makeField({
      label: 'Reply Tone',
      widget: 'RADIO',
      options: ['Friendly', 'Formal'],
    })

    const builderDef: BuilderDefinition = {
      schema: {
        type: 'object',
        required: ['tone'],
        properties: {
          tone: { type: 'string' },
        },
      },
      layout: {
        steps: [
          {
            id: 'general',
            label: 'General',
            order: 1,
            sections: [{ id: 'main', label: 'Settings', order: 1 }],
          },
        ],
        fields: {
          '/tone': radioField,
        },
      },
    }

    mockUseSchema.mockReturnValue({
      schema: builderDef,
      layout: builderDef.layout,
      loading: false,
      error: null,
    })

    render(
      <DynamicForm
        assetType="Agent"
        mode="CREATE"
        initialData={{}}
        onSubmit={onSubmit}
      />
    )

    // Submit without selecting anything -> validation error appears
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Reply Tone is required')
    expect(onSubmit).not.toHaveBeenCalled()

    // Choose Formal -> Save -> submits exact string option value
    await user.click(screen.getByRole('radio', { name: 'Formal' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({ tone: 'Formal' })
    })
  })

  it('falls back to a plain text input for non-admins when widget type is unknown, and shows debug note only to admins', () => {
    const unknownField = makeField({
      label: 'Special Setting',
      widget: 'CUSTOM_FUTURE_WIDGET' as unknown as LayoutField['widget'],
    })
    const onChange = vi.fn()

    const { rerender } = render(
      <WidgetFactory field={unknownField} value="hello" onChange={onChange} />
    )

    // Non-admin never sees "Unknown widget type" and gets a plain text input
    expect(screen.queryByText(/Unknown widget type/i)).not.toBeInTheDocument()
    const input = screen.getByPlaceholderText('Special Setting') as HTMLInputElement
    expect(input).toBeInTheDocument()
    expect(input.value).toBe('hello')

    // Admin sees the Unknown widget type note
    useAuthStore.setState({ roleIds: ['admin'] })
    rerender(<WidgetFactory field={unknownField} value="hello" onChange={onChange} />)

    expect(screen.getByText('Unknown widget type: CUSTOM_FUTURE_WIDGET')).toBeInTheDocument()
  })
})

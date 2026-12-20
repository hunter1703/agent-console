import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import React from 'react'
import { FormField } from '../FormField'
import { DynamicSchemaWidget } from '../widgets/DynamicSchemaWidget'
import type { LayoutField } from '@/lib/types/schema'

vi.mock('../widgets/WidgetFactory', () => ({
  WidgetFactory: ({ field }: { field: LayoutField }) => (
    <div data-testid={`widget-${field.label}`} />
  ),
}))

describe('Connection form friendly labels & hidden empty schema (C4)', () => {
  it('renders Auth Type as "How to sign in" and Inputs as "Details"', () => {
    const authField: LayoutField = {
      type: 'string',
      label: 'Auth Type',
      order: 1,
      currentAccess: 'REQUIRED',
    }
    const inputsField: LayoutField = {
      type: 'object',
      label: 'Inputs',
      order: 2,
      currentAccess: 'OPTIONAL',
    }

    render(
      <div>
        <FormField
          pointer="#/properties/authType"
          field={authField}
          value=""
          onChange={vi.fn()}
          required
        />
        <FormField
          pointer="#/properties/inputs"
          field={inputsField}
          value={{}}
          onChange={vi.fn()}
        />
      </div>
    )

    expect(screen.getByText('How to sign in')).toBeInTheDocument()
    expect(screen.getByText('Details')).toBeInTheDocument()
    expect(screen.queryByText('Auth Type')).not.toBeInTheDocument()
    expect(screen.queryByText('Inputs')).not.toBeInTheDocument()
  })

  it('hides "No schema available" box when DynamicSchemaWidget has no nested schema', () => {
    const inputsField: LayoutField = {
      type: 'object',
      label: 'Inputs',
      order: 1,
      currentAccess: 'OPTIONAL',
    }

    render(
      <DynamicSchemaWidget
        field={inputsField}
        value={null}
        onChange={vi.fn()}
        formData={{}}
      />
    )

    expect(screen.getByRole('button', { name: 'Details' })).toBeInTheDocument()
    expect(screen.queryByText('No schema available')).not.toBeInTheDocument()
    expect(screen.queryByText('No configuration fields available')).not.toBeInTheDocument()
  })
})

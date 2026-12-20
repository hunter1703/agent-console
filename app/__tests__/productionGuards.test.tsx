import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { NextRequest } from 'next/server'
import { proxy } from '../../proxy'
import { DynamicForm } from '@/components/forms/DynamicForm'
import type { FormSchema, FormLayout } from '@/lib/types/schema'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

vi.mock('@/lib/api/schemas', () => ({
  useSchema: () => ({
    schema: { type: 'object', properties: {} },
    layout: {},
    loading: false,
    error: null,
  }),
}))

describe('Production demo route proxy & DynamicForm defensive guards', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns HTTP 404 rewrite for demo routes outside development and allows them in development', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const prodRes = proxy(new NextRequest('http://localhost:3000/chat-demo'))
    expect(prodRes.status).toBe(404)

    vi.stubEnv('NODE_ENV', 'development')
    const devRes = proxy(new NextRequest('http://localhost:3000/chat-demo'))
    expect(devRes.status).toBe(200)
  })

  it('renders nothing instead of throwing when DynamicForm layout.fields is missing', () => {
    expect(() =>
      render(
        <DynamicForm
          assetType="Agent"
          mode="CREATE"
          schema={{ type: 'object', properties: {} } as unknown as FormSchema}
          layout={{} as unknown as FormLayout}
          onSubmit={vi.fn()}
        />
      )
    ).not.toThrow()

    expect(screen.queryByText('No schema available')).not.toBeInTheDocument()
  })
})

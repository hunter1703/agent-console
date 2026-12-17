import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DevOnlyLayout } from '../DevOnlyLayout'

const mockNotFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND')
})

vi.mock('next/navigation', () => ({
  notFound: () => mockNotFound(),
}))

describe('DevOnlyLayout', () => {
  const originalNodeEnv = process.env.NODE_ENV

  afterEach(() => {
    vi.stubEnv('NODE_ENV', originalNodeEnv)
    mockNotFound.mockClear()
  })

  it('renders children when NODE_ENV is development', () => {
    vi.stubEnv('NODE_ENV', 'development')

    render(
      <DevOnlyLayout>
        <div>Demo content</div>
      </DevOnlyLayout>
    )

    expect(screen.getByText('Demo content')).toBeInTheDocument()
    expect(mockNotFound).not.toHaveBeenCalled()
  })

  it('calls notFound when NODE_ENV is production', () => {
    vi.stubEnv('NODE_ENV', 'production')

    expect(() =>
      DevOnlyLayout({ children: <div>Demo content</div> })
    ).toThrow('NEXT_NOT_FOUND')

    expect(mockNotFound).toHaveBeenCalledTimes(1)
  })
})

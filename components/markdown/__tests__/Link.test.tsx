import '@testing-library/jest-dom/vitest'
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Link } from '../Link'

describe('Markdown Link (B3)', () => {
  it('renders readable link color and default underline with hover thicken + external icon', () => {
    render(<Link href="https://example.com">Source article</Link>)
    const anchor = screen.getByRole('link', { name: 'Source article' })
    expect(anchor).toHaveClass(
      'text-amber-700',
      'dark:text-primary',
      'underline',
      'underline-offset-2',
      'decoration-1',
      'hover:decoration-2'
    )
    expect(anchor).toHaveAttribute('target', '_blank')
    expect(anchor.querySelector('svg')).toBeInTheDocument()
  })
})

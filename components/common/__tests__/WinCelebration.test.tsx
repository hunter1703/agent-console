import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { WinCelebration } from '../WinCelebration'

vi.mock('react-confetti-explosion', () => ({
  default: () => <div data-testid="confetti-burst" />,
}))

describe('WinCelebration', () => {
  const originalMatchMedia = window.matchMedia

  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  it('renders confetti when active and motion is allowed', () => {
    render(<WinCelebration active={true} />)
    expect(screen.getByTestId('win-celebration')).toBeInTheDocument()
    expect(screen.getByTestId('confetti-burst')).toBeInTheDocument()
  })

  it('suppresses confetti when prefers-reduced-motion is enabled', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))

    const { container } = render(<WinCelebration active={true} />)
    expect(container).toBeEmptyDOMElement()
  })
})

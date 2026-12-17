import '@testing-library/jest-dom/vitest'
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TokenUsageBadge } from '../TokenUsageBadge'
import { useAuthStore } from '@/lib/store/auth'

const sampleUsage = {
  'call-1': {
    inputTokens: 1200,
    outputTokens: 350,
    thinkingTokens: 100,
    cachedTokens: 0,
    totalTokens: 1650,
  },
}

describe('TokenUsageBadge', () => {
  beforeEach(() => {
    useAuthStore.setState({
      isAuthenticated: true,
      isChecking: false,
      user: { id: 'user-1', displayName: 'Megh' },
      roleIds: ['user'],
    })
  })

  it('stays hidden for normal users', () => {
    const { container } = render(<TokenUsageBadge usage={sampleUsage} />)
    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByTestId('token-usage')).not.toBeInTheDocument()
  })

  it('renders token usage details for admin users', () => {
    useAuthStore.setState({ roleIds: ['admin'] })

    render(<TokenUsageBadge usage={sampleUsage} />)

    expect(screen.getByTestId('token-usage')).toBeInTheDocument()
    expect(screen.getByText('Total')).toBeInTheDocument()
  })

  it('hides when total tokens are zero even for admin users', () => {
    useAuthStore.setState({ roleIds: ['admin'] })

    const { container } = render(<TokenUsageBadge usage={{}} />)
    expect(container).toBeEmptyDOMElement()
  })
})

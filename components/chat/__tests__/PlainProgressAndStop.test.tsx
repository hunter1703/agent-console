import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlainProgressCard } from '../PlainProgressCard'
import { MessageInput } from '../MessageInput'

describe('PlainProgressCard', () => {
  it('shows friendly summary by default and reveals technical details behind Show details', async () => {
    const user = userEvent.setup()

    render(
      <PlainProgressCard summary={{ label: 'Found 12 sources', status: 'completed' }}>
        <div>Raw JSON payload details</div>
      </PlainProgressCard>
    )

    expect(screen.getByText('Found 12 sources')).toBeInTheDocument()
    expect(screen.queryByText('Raw JSON payload details')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Show details/i }))
    expect(screen.getByText('Raw JSON payload details')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Hide details/i })).toBeInTheDocument()
  })
})

describe('MessageInput Stop button', () => {
  it('shows Stop button while agent is working and calls onStop when clicked', async () => {
    const user = userEvent.setup()
    const onStop = vi.fn()

    const { rerender } = render(
      <MessageInput value="" onChange={vi.fn()} onStop={onStop} isStreaming={true} disabled={true} />
    )

    const stopButton = screen.getByRole('button', { name: 'Stop the answer' })
    expect(stopButton).toBeInTheDocument()
    expect(stopButton).toHaveTextContent('Stop')
    expect(screen.queryByRole('button', { name: 'Send message' })).not.toBeInTheDocument()

    await user.click(stopButton)
    expect(onStop).toHaveBeenCalledTimes(1)

    // Stopping state disables Stop button and shows "Stopping…"
    rerender(
      <MessageInput
        value=""
        onChange={vi.fn()}
        onStop={onStop}
        isStreaming={true}
        isStopping={true}
        disabled={true}
      />
    )
    expect(screen.getByRole('button', { name: 'Stop the answer' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Stop the answer' })).toHaveTextContent('Stopping…')

    // Old backend (stopSupported=false) hides the Stop button
    rerender(
      <MessageInput
        value=""
        onChange={vi.fn()}
        onStop={onStop}
        isStreaming={true}
        stopSupported={false}
        disabled={true}
      />
    )
    expect(screen.queryByRole('button', { name: 'Stop the answer' })).not.toBeInTheDocument()
  })
})

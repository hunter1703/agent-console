import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AnswerActions } from '../AnswerActions'

describe('AnswerActions', () => {
  const originalShare = navigator.share
  const originalOpen = window.open
  const originalClipboard = navigator.clipboard

  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    })
  })

  afterEach(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: originalShare,
    })
    window.open = originalOpen
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    })
  })

  it('copies answer text and toggles Copied feedback', async () => {
    const user = userEvent.setup()
    const writeSpy = vi.spyOn(navigator.clipboard, 'writeText')

    render(<AnswerActions messageId="m1" content="Here is your summary." />)

    await user.click(screen.getByRole('button', { name: 'Copy answer' }))
    expect(writeSpy).toHaveBeenCalledWith('Here is your summary.')
    expect(screen.getByRole('button', { name: 'Copied answer' })).toBeInTheDocument()
  })

  it('uses Web Share API when available and falls back to WhatsApp share link otherwise', async () => {
    const user = userEvent.setup()
    const shareMock = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: shareMock })

    const { rerender } = render(<AnswerActions messageId="m1" content="Hello team" />)
    await user.click(screen.getByRole('button', { name: 'Share answer' }))
    expect(shareMock).toHaveBeenCalledWith({ text: 'Hello team' })

    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    const openMock = vi.fn()
    window.open = openMock

    rerender(<AnswerActions messageId="m2" content="Hello team" />)
    await user.click(screen.getByRole('button', { name: 'Share answer' }))
    expect(openMock).toHaveBeenCalledWith(
      'https://wa.me/?text=Hello%20team',
      '_blank',
      'noopener,noreferrer'
    )
  })

  it('sends follow-up prompts for Make shorter and Translate (Hindi, Gujarati)', async () => {
    const user = userEvent.setup()
    const onFollowUp = vi.fn()

    render(
      <AnswerActions messageId="m1" content="Long text" onFollowUp={onFollowUp} />
    )

    await user.click(screen.getByRole('button', { name: 'Make shorter' }))
    expect(onFollowUp).toHaveBeenCalledWith('Please make your last answer shorter and simpler.')

    await user.click(screen.getByRole('button', { name: 'Translate answer' }))
    await user.click(screen.getByRole('menuitem', { name: 'Hindi' }))
    expect(onFollowUp).toHaveBeenCalledWith('Please translate your last answer into Hindi.')

    await user.click(screen.getByRole('button', { name: 'Translate answer' }))
    await user.click(screen.getByRole('menuitem', { name: 'Gujarati' }))
    expect(onFollowUp).toHaveBeenCalledWith('Please translate your last answer into Gujarati.')
  })

  it('toggles thumbs up and thumbs down feedback states', async () => {
    const user = userEvent.setup()

    render(<AnswerActions messageId="m1" content="Helpful reply" />)

    const upButton = screen.getByRole('button', { name: 'Helpful' })
    const downButton = screen.getByRole('button', { name: 'Not helpful' })

    expect(upButton).toHaveAttribute('aria-pressed', 'false')
    expect(downButton).toHaveAttribute('aria-pressed', 'false')

    await user.click(upButton)
    expect(upButton).toHaveAttribute('aria-pressed', 'true')
    expect(downButton).toHaveAttribute('aria-pressed', 'false')

    await user.click(downButton)
    expect(upButton).toHaveAttribute('aria-pressed', 'false')
    expect(downButton).toHaveAttribute('aria-pressed', 'true')
  })

  it('disables Make shorter and Translate with aria-disabled and wait title when followUpDisabled is true', async () => {
    const user = userEvent.setup()
    const onFollowUp = vi.fn()

    render(
      <AnswerActions
        messageId="m1"
        content="Long text"
        onFollowUp={onFollowUp}
        followUpDisabled={true}
      />
    )

    const shorterBtn = screen.getByRole('button', { name: 'Make shorter' })
    const translateBtn = screen.getByRole('button', { name: 'Translate answer' })

    expect(shorterBtn).toBeDisabled()
    expect(shorterBtn).toHaveAttribute('aria-disabled', 'true')
    expect(shorterBtn).toHaveAttribute('title', 'Please wait for the current answer')

    expect(translateBtn).toBeDisabled()
    expect(translateBtn).toHaveAttribute('aria-disabled', 'true')
    expect(translateBtn).toHaveAttribute('title', 'Please wait for the current answer')

    await user.click(shorterBtn)
    await user.click(translateBtn)
    expect(onFollowUp).not.toHaveBeenCalled()
  })

  it('asks for inline confirmation on Try again and stays disabled while followUpDisabled is true (S8)', async () => {
    const user = userEvent.setup()
    const onTryAgain = vi.fn()

    const { rerender } = render(
      <AnswerActions
        messageId="m1"
        content="Draft"
        onTryAgain={onTryAgain}
        followUpDisabled={true}
      />
    )

    const disabledBtn = screen.getByRole('button', { name: 'Try again' })
    expect(disabledBtn).toBeDisabled()

    rerender(
      <AnswerActions
        messageId="m1"
        content="Draft"
        onTryAgain={onTryAgain}
        followUpDisabled={false}
      />
    )

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('Replace this answer with a new one?')).toBeInTheDocument()
    expect(onTryAgain).not.toHaveBeenCalled()

    // Cancelling closes prompt without calling onTryAgain
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onTryAgain).not.toHaveBeenCalled()

    // Confirming calls onTryAgain
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await user.click(screen.getByRole('button', { name: 'Yes, replace' }))
    expect(onTryAgain).toHaveBeenCalledTimes(1)
  })
})
